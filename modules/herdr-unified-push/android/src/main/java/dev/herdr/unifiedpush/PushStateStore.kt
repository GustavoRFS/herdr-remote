package dev.herdr.unifiedpush

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object PushStateStore {
  private const val alias = "herdr-unifiedpush-endpoint"
  private const val preferences = "herdr-unifiedpush-encrypted"
  private const val stateKey = "endpoint"

  private fun secretKey(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val existing = store.getKey(alias, null) as? SecretKey
    if (existing != null) return existing
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setRandomizedEncryptionRequired(true)
      .build())
    return generator.generateKey()
  }

  fun write(context: Context, json: JSONObject?) {
    val prefs = context.getSharedPreferences(preferences, Context.MODE_PRIVATE)
    if (json == null) {
      prefs.edit().remove(stateKey).apply()
      return
    }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, secretKey())
    val ciphertext = cipher.doFinal(json.toString().toByteArray(Charsets.UTF_8))
    val combined = cipher.iv + ciphertext
    prefs.edit().putString(stateKey, Base64.encodeToString(combined, Base64.NO_WRAP)).apply()
  }

  fun read(context: Context): Map<String, String>? {
    val encoded = context.getSharedPreferences(preferences, Context.MODE_PRIVATE).getString(stateKey, null) ?: return null
    val combined = Base64.decode(encoded, Base64.NO_WRAP)
    if (combined.size < 13) return null
    val iv = combined.copyOfRange(0, 12)
    val ciphertext = combined.copyOfRange(12, combined.size)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
    val json = JSONObject(String(cipher.doFinal(ciphertext), Charsets.UTF_8))
    return mapOf(
      "endpoint" to json.optString("endpoint"),
      "p256dh" to json.optString("p256dh"),
      "auth" to json.optString("auth"),
      "distributor" to json.optString("distributor"),
    )
  }
}
