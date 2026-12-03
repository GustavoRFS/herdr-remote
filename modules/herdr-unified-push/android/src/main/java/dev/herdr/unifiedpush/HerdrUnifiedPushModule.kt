package dev.herdr.unifiedpush

import android.app.Activity
import android.content.Context
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.unifiedpush.android.connector.UnifiedPush
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec

object UnifiedPushEventBus {
  @Volatile var listener: ((String, Map<String, String>) -> Unit)? = null
}

class HerdrUnifiedPushModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HerdrUnifiedPush")
    Events("onEndpoint", "onMessage", "onError")

    OnCreate {
      UnifiedPushEventBus.listener = { event, payload -> sendEvent(event, payload) }
    }
    OnDestroy {
      UnifiedPushEventBus.listener = null
    }

    AsyncFunction("getDistributors") {
      val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
      UnifiedPush.getDistributors(context)
    }

    AsyncFunction("getSavedDistributor") {
      val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
      UnifiedPush.getAckDistributor(context) ?: UnifiedPush.getSavedDistributor(context)
    }

    AsyncFunction("getEndpoint") {
      val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
      PushStateStore.read(context)
    }

    AsyncFunction("generateVapidKeyPair") {
      val generator = KeyPairGenerator.getInstance("EC")
      generator.initialize(ECGenParameterSpec("secp256r1"))
      val pair = generator.generateKeyPair()
      val publicKey = pair.public as ECPublicKey
      val point = publicKey.w
      val encodedPublic = byteArrayOf(4) + fixed32(point.affineX) + fixed32(point.affineY)
      mapOf(
        "privateKey" to Base64.encodeToString(pair.private.encoded, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING),
        "publicKey" to Base64.encodeToString(encodedPublic, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING),
      )
    }

    AsyncFunction("register") { vapid: String, promise: Promise ->
      val context = appContext.reactContext ?: run {
        promise.reject("UNIFIEDPUSH_CONTEXT", "Android context is unavailable", null)
        return@AsyncFunction
      }
      val activity = appContext.currentActivity as? Activity ?: run {
        promise.reject("UNIFIEDPUSH_ACTIVITY", "UnifiedPush must be configured while the app is open", null)
        return@AsyncFunction
      }
      UnifiedPush.tryUseCurrentOrDefaultDistributor(activity) { success ->
        if (!success) {
          promise.reject("UNIFIEDPUSH_DISTRIBUTOR", "No UnifiedPush distributor was selected", null)
        } else {
          try {
            UnifiedPush.register(context, "herdr-remote", "Herdr Remote agent alerts", vapid)
            promise.resolve(true)
          } catch (error: Exception) {
            promise.reject("UNIFIEDPUSH_REGISTER", error.message ?: "Registration failed", error)
          }
        }
      }
    }

    AsyncFunction("unregister") { instance: String ->
      val context = appContext.reactContext ?: return@AsyncFunction
      UnifiedPush.unregister(context, instance)
      PushStateStore.write(context, null)
    }
  }

  private fun fixed32(value: BigInteger): ByteArray {
    val source = value.toByteArray().let { bytes -> if (bytes.size > 32 && bytes[0] == 0.toByte()) bytes.copyOfRange(1, bytes.size) else bytes }
    val result = ByteArray(32)
    val copy = minOf(source.size, result.size)
    System.arraycopy(source, source.size - copy, result, result.size - copy, copy)
    return result
  }
}
