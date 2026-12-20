import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { webOrigins } from '../common/origins';
import { StaffUser } from '../auth/staff-user';

/**
 * Live updates.
 * - Staff screens connect with { auth: { token: <JWT> } } and join the "staff" room
 *   (plus "role:KITCHEN", "role:WAITER" ...).
 * - A guest phone emits "order:watch" with an order id to follow that order.
 * Events sent: order.created, order.updated, payment.updated, menu.updated
 */
@WebSocketGateway({ cors: { origin: webOrigins(), credentials: true } })
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;
  private log = new Logger('Realtime');

  constructor(private jwt: JwtService) {}

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token as string | undefined;
    if (!token) return; // guest
    try {
      const user = (await this.jwt.verifyAsync(token)) as StaffUser;
      client.data.user = user;
      await client.join(['staff', `role:${user.role}`]);
    } catch {
      client.emit('auth.error', { message: 'Session expired, please sign in again' });
    }
  }

  @SubscribeMessage('order:watch')
  async watch(@ConnectedSocket() client: Socket, @MessageBody() orderId: string) {
    if (typeof orderId === 'string' && orderId.length < 40) await client.join(`order:${orderId}`);
    return { ok: true };
  }

  @SubscribeMessage('order:unwatch')
  async unwatch(@ConnectedSocket() client: Socket, @MessageBody() orderId: string) {
    await client.leave(`order:${orderId}`);
    return { ok: true };
  }

  orderCreated(order: { id: string }) {
    this.server?.to('staff').emit('order.created', order);
  }

  orderUpdated(order: { id: string }) {
    this.server?.to('staff').to(`order:${order.id}`).emit('order.updated', order);
  }

  paymentUpdated(payment: { orderId: string }) {
    this.server?.to('staff').to(`order:${payment.orderId}`).emit('payment.updated', payment);
  }

  menuUpdated() {
    this.server?.emit('menu.updated', { at: new Date().toISOString() });
  }
}
