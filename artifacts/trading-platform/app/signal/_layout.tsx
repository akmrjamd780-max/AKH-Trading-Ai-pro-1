import { Stack } from "expo-router";

export default function SignalLayout() {
  return (
    <Stack>
      <Stack.Screen name="[id]" options={{ presentation: "card", title: "Signal Details" }} />
    </Stack>
  );
}
