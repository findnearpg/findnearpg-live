import { View } from 'react-native';
import { Field } from './ui';
import { space } from './theme';

const quantities = [
  ['sharing', 'People sharing', 1],
  ['monthlyRent', 'Monthly rent ₹', 6],
  ['deposit', 'Deposit ₹', 7],
  ['totalBeds', 'Total beds', 3],
  ['availableBeds', 'Beds free now', 3],
] as const;

export type RoomDraft = Record<'name' | (typeof quantities)[number][0], string>;

export function blankRoom(index: number): RoomDraft {
  return {
    name: index === 0 ? 'Single sharing' : 'Double sharing',
    sharing: index === 0 ? '1' : '2',
    monthlyRent: '',
    deposit: '0',
    totalBeds: '',
    availableBeds: '0',
  };
}

export function RoomFields({ room, change }: { room: RoomDraft; change: (room: RoomDraft) => void }) {
  return (
    <>
      <Field
        label="Sharing name"
        value={room.name}
        onChangeText={(name) => change({ ...room, name })}
        maxLength={40}
        required
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {quantities.map(([key, label, length]) => (
          <View key={key} style={{ flexBasis: 140, flexGrow: 1 }}>
            <Field
              label={label}
              keyboardType="number-pad"
              maxLength={length}
              value={room[key]}
              required
              onChangeText={(value) => change({ ...room, [key]: value.replace(/\D/g, '') })}
            />
          </View>
        ))}
      </View>
    </>
  );
}
