import { Stack } from "expo-router";

// Every page here draws its own Back at the top.
export default function JobsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
      <Stack.Screen name="[id]" options={{ title: "Car" }} />
      <Stack.Screen name="arrive/[jobId]" options={{ title: "Car is here" }} />
      <Stack.Screen name="inspection/[jobId]" options={{ title: "Car check" }} />
      <Stack.Screen name="messages/[jobId]" options={{ title: "Messages" }} />
    </Stack>
  );
}
