import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { api } from '../api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const LiveContext = createContext({ unread: 0, refresh() {}, tick: 0 });

export function LiveProvider({ children }) {
  const { user } = useAuth();
  const push = useToast();
  const [unread, setUnread] = useState(0);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) {
      setUnread(0);
      return;
    }
    try {
      const { data } = await api.get('/api/notifications');
      setUnread(data.unread || 0);
    } catch (_error) {
      // The bell can stay quiet if the request fails. The page will retry.
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return undefined;
    const socket = io({ path: '/socket.io', withCredentials: true });
    socket.on('notification', (note) => {
      setUnread((count) => count + 1);
      push(note.title);
      setTick((value) => value + 1);
    });
    socket.on('item:matching', () => setTick((value) => value + 1));
    return () => socket.disconnect();
  }, [user, push]);

  return (
    <LiveContext.Provider value={{ unread, refresh, tick }}>
      {children}
    </LiveContext.Provider>
  );
}

export function useLive() {
  return useContext(LiveContext);
}
