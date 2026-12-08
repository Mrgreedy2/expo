import { View } from 'react-native';

type IconProps = {
  color: string;
  size?: number;
};

export function HomeIcon({ color, size = 22 }: IconProps) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.42,
          height: size * 0.42,
          borderLeftWidth: 2,
          borderTopWidth: 2,
          borderColor: color,
          transform: [{ rotate: '45deg' }],
          marginTop: size * 0.1,
        }}
      />
      <View
        style={{
          width: size * 0.6,
          height: size * 0.4,
          borderWidth: 2,
          borderTopWidth: 0,
          borderColor: color,
          marginTop: -size * 0.04,
        }}
      />
    </View>
  );
}

export function TransferIcon({ color, size = 22 }: IconProps) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', gap: size * 0.2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ height: 2, width: size * 0.5, backgroundColor: color }} />
        <View
          style={{
            width: 0,
            height: 0,
            borderTopWidth: 4,
            borderBottomWidth: 4,
            borderLeftWidth: 6,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderLeftColor: color,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
        <View
          style={{
            width: 0,
            height: 0,
            borderTopWidth: 4,
            borderBottomWidth: 4,
            borderRightWidth: 6,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderRightColor: color,
          }}
        />
        <View style={{ height: 2, width: size * 0.5, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function CardIcon({ color, size = 22 }: IconProps) {
  return (
    <View
      style={{
        width: size,
        height: size * 0.72,
        borderRadius: 4,
        borderWidth: 2,
        borderColor: color,
      }}>
      <View style={{ height: 4, backgroundColor: color, marginTop: size * 0.16 }} />
    </View>
  );
}

export function ProfileIcon({ color, size = 22 }: IconProps) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.34,
          height: size * 0.34,
          borderRadius: size,
          borderWidth: 2,
          borderColor: color,
        }}
      />
      <View
        style={{
          width: size * 0.66,
          height: size * 0.28,
          borderWidth: 2,
          borderBottomWidth: 0,
          borderTopLeftRadius: size,
          borderTopRightRadius: size,
          borderColor: color,
          marginTop: size * 0.08,
        }}
      />
    </View>
  );
}

export function ActivityIcon({ color, size = 22 }: IconProps) {
  const heights = [0.4, 0.75, 0.55, 0.95];
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', alignItems: 'flex-end', gap: size * 0.12 }}>
      {heights.map((height, index) => (
        <View
          key={index}
          style={{
            width: size * 0.16,
            height: size * height,
            borderRadius: 2,
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  );
}

export function CheckIcon({ color, size = 24 }: IconProps) {
  return (
    <View
      style={{
        width: size * 0.42,
        height: size * 0.72,
        borderRightWidth: 2,
        borderBottomWidth: 2,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
        marginTop: -4,
      }}
    />
  );
}
