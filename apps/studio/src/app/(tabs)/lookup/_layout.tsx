import { Stack } from "expo-router";

// Every page here draws its own Back at the top.
export default function LookupLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
      <Stack.Screen name="index" options={{ title: "Find" }} />
      <Stack.Screen name="customer/[id]" options={{ title: "Customer" }} />
      <Stack.Screen name="vehicle/[id]" options={{ title: "Car" }} />
    </Stack>
  );
}
