import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts as useInterFonts,
} from "@expo-google-fonts/inter";
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
} from "@expo-google-fonts/cairo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TradingModeProvider } from "@/contexts/TradingModeContext";
import { WatchlistProvider } from "@/contexts/WatchlistContext";
import { JournalProvider } from "@/contexts/JournalContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { AlertsProvider } from "@/contexts/AlertsContext";
import { LivePriceProvider } from "@/contexts/LivePriceContext";
import { DrawerProvider } from "@/contexts/DrawerContext";
import { SelectedSymbolProvider } from "@/contexts/SelectedSymbolContext";
import { EnginesProvider } from "@/contexts/EnginesContext";

SplashScreen.preventAutoHideAsync();
const queryClient = new QueryClient();

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerBackTitle: "Back", headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="signal" options={{ headerShown: false, presentation: "modal" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useInterFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <LanguageProvider>
              <SettingsProvider>
                <TradingModeProvider>
                  <WatchlistProvider>
                    <JournalProvider>
                      <AlertsProvider>
                        <LivePriceProvider>
                          <SelectedSymbolProvider>
                            <DrawerProvider>
                              <EnginesProvider>
                                <GestureHandlerRootView style={{ flex: 1 }}>
                                  <KeyboardProvider>
                                    <RootLayoutNav />
                                  </KeyboardProvider>
                                </GestureHandlerRootView>
                              </EnginesProvider>
                            </DrawerProvider>
                          </SelectedSymbolProvider>
                        </LivePriceProvider>
                      </AlertsProvider>
                    </JournalProvider>
                  </WatchlistProvider>
                </TradingModeProvider>
              </SettingsProvider>
            </LanguageProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
