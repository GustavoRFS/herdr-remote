import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import { GripVertical } from 'lucide-react-native';

export type ConnectionReorderHandleProps = {
  connectionId: string;
  label: string;
  color: string;
  onDragStart: (connectionId: string) => void;
  onDragMove: (connectionId: string, offsetY: number) => void;
  onDragEnd: (connectionId: string, offsetY: number) => void;
};

export function ConnectionReorderHandle({ connectionId, label, color, onDragStart, onDragMove, onDragEnd }: ConnectionReorderHandleProps) {
  const touchStartedAt = useRef(0);
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) => Date.now() - touchStartedAt.current >= 300 && Math.abs(gesture.dy) >= 8,
    onMoveShouldSetPanResponderCapture: (_event, gesture) => Date.now() - touchStartedAt.current >= 300 && Math.abs(gesture.dy) >= 8,
    onPanResponderGrant: () => onDragStart(connectionId),
    onPanResponderMove: (_event, gesture) => onDragMove(connectionId, gesture.dy),
    onPanResponderRelease: (_event, gesture) => onDragEnd(connectionId, gesture.dy),
    onPanResponderTerminate: (_event, gesture) => onDragEnd(connectionId, gesture.dy),
  }), [connectionId, onDragEnd, onDragMove, onDragStart]);

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      onTouchStart={() => { touchStartedAt.current = Date.now(); }}
      className="h-10 w-8 items-center justify-center rounded-md active:bg-muted"
    >
      <GripVertical size={18} color={color} />
    </View>
  );
}
