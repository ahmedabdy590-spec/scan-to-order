import { io } from 'socket.io-client';
import { useEffect, useRef } from 'react';
import { API_URL } from './axios';

/**
 * Opens one Socket.IO connection for the component and calls handlers on events.
 * Staff pass their token; guests pass watchOrderId to follow one order.
 */
export function useSocket({ token, watchOrderId, handlers }) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const socket = io(API_URL, { auth: token ? { token } : {}, transports: ['websocket', 'polling'] });
    const events = ['order.created', 'order.updated', 'payment.updated', 'menu.updated'];
    events.forEach((e) => socket.on(e, (data) => ref.current?.[e]?.(data)));
    const watch = () => watchOrderId && socket.emit('order:watch', watchOrderId);
    socket.on('connect', () => {
      watch();
      ref.current?.connect?.();
    });
    socket.on('disconnect', () => ref.current?.disconnect?.());
    return () => socket.close();
  }, [token, watchOrderId]);
}
