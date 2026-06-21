import { Alert } from "react-native";

export interface AlertNotification {
  id: string;
  title: string;
  body: string;
  symbol: string;
  timestamp: number;
  read: boolean;
  type: "price" | "signal" | "structure" | "session" | "news";
}

let notifications: AlertNotification[] = [];

export function scheduleNotification(
  title: string,
  body: string,
  symbol: string,
  type: AlertNotification["type"]
): AlertNotification {
  const notif: AlertNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    title,
    body,
    symbol,
    timestamp: Date.now(),
    read: false,
    type,
  };
  notifications.unshift(notif);
  // Keep only last 50
  if (notifications.length > 50) notifications = notifications.slice(0, 50);
  return notif;
}

export function getNotifications(): AlertNotification[] {
  return [...notifications];
}

export function getUnreadCount(): number {
  return notifications.filter((n) => !n.read).length;
}

export function markAsRead(id: string): void {
  const n = notifications.find((n) => n.id === id);
  if (n) n.read = true;
}

export function markAllAsRead(): void {
  notifications.forEach((n) => (n.read = true));
}

export function clearNotifications(): void {
  notifications = [];
}

export function checkPriceAlert(
  symbol: string,
  currentPrice: number,
  threshold: number,
  type: "above" | "below"
): boolean {
  if (type === "above" && currentPrice >= threshold) return true;
  if (type === "below" && currentPrice <= threshold) return true;
  return false;
}

export function checkSessionOverlapAlert(): boolean {
  // Check if we're in a high-volatility overlap period
  const hour = new Date().getUTCHours();
  // London-NY overlap: 12:00 - 16:00 UTC
  return hour >= 12 && hour < 16;
}

export function getNotificationSound(type: AlertNotification["type"]): string {
  const sounds: Record<string, string> = {
    price: "price_alert",
    signal: "signal_alert",
    structure: "structure_alert",
    session: "session_alert",
    news: "news_alert",
  };
  return sounds[type] || "default";
}
