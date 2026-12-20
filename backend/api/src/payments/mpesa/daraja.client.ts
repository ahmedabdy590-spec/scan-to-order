import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { darajaTimestamp } from '../../common/time';

export interface StkPushResult {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
}

export interface StkQueryResult {
  ResponseCode?: string;
  ResultCode?: string | number;
  ResultDesc?: string;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Talks to Safaricom Daraja (Lipa na M-Pesa Online / STK push).
 * MPESA_ENV: sandbox | production. ("mock" never reaches this class.)
 */
@Injectable()
export class DarajaClient {
  private log = new Logger('Daraja');
  private token?: { value: string; expires: number };

  get env() {
    return (process.env.MPESA_ENV || 'mock').toLowerCase();
  }

  private get base() {
    return this.env === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
  }

  private get shortcode() {
    return process.env.MPESA_SHORTCODE || '174379';
  }

  private password(timestamp: string) {
    return Buffer.from(`${this.shortcode}${process.env.MPESA_PASSKEY}${timestamp}`).toString('base64');
  }

  callbackUrl() {
    const url = new URL(process.env.MPESA_CALLBACK_URL || 'https://example.com/payments/mpesa/callback');
    url.searchParams.set('key', process.env.MPESA_CALLBACK_SECRET || '');
    return url.toString();
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expires > Date.now() + 60_000) return this.token.value;
    const basic = Buffer.from(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`).toString('base64');
    const res = await fetch(`${this.base}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${basic}` },
    });
    if (!res.ok) {
      this.log.error(`OAuth failed: ${res.status} ${await res.text()}`);
      throw new ServiceUnavailableException('M-Pesa is not reachable right now. Please pay the waiter instead.');
    }
    const body = (await res.json()) as { access_token: string; expires_in: string };
    this.token = { value: body.access_token, expires: Date.now() + Number(body.expires_in || 3599) * 1000 };
    return this.token.value;
  }

  async stkPush(args: { phone: string; amount: number; accountRef: string; description: string }): Promise<StkPushResult> {
    const timestamp = darajaTimestamp();
    const isTill = (process.env.MPESA_TYPE || 'PAYBILL').toUpperCase() === 'TILL';
    const body = {
      BusinessShortCode: this.shortcode,
      Password: this.password(timestamp),
      Timestamp: timestamp,
      TransactionType: isTill ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
      Amount: Math.ceil(args.amount),
      PartyA: args.phone,
      PartyB: isTill ? process.env.MPESA_TILL_NUMBER : this.shortcode,
      PhoneNumber: args.phone,
      CallBackURL: this.callbackUrl(),
      AccountReference: args.accountRef.slice(0, 12),
      TransactionDesc: args.description.slice(0, 13),
    };
    const res = await fetch(`${this.base}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as StkPushResult & { errorMessage?: string };
    if (!res.ok || json.ResponseCode !== '0') {
      this.log.warn(`STK push refused: ${res.status} ${JSON.stringify(json)}`);
      throw new ServiceUnavailableException(json.errorMessage || json.ResponseDescription || 'M-Pesa could not send the prompt');
    }
    return json;
  }

  async stkQuery(checkoutRequestId: string): Promise<StkQueryResult> {
    const timestamp = darajaTimestamp();
    const res = await fetch(`${this.base}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: this.shortcode,
        Password: this.password(timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      }),
    });
    return (await res.json().catch(() => ({}))) as StkQueryResult;
  }
}
