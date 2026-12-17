import type { ProviderMockHandler, ProviderWebhookMockParams } from '../core/provider-module';
import { NormalizedStatus, type NormalizedWebhookEvent } from '../core/provider-types';
import { readField, receiptMapping } from './direct-receipts';
import { accepted, object, single } from './sms-fields';

const undelivered = ['undeliv', 'expired', 'rejectd', 'rejected', 'undelivered', 'failed'];
export function parseSmsReceipts(providerId: string, payload: unknown, allowRelay = true): NormalizedWebhookEvent[] {
  const mapping = receiptMapping(providerId);
  const events = new Map<string, NormalizedWebhookEvent>();
  function emit(id: unknown, value: unknown, success: string[], failure: string[]) {
    const providerMessageId = accepted(id)?.providerMessageId;
    if (!providerMessageId || (typeof value !== 'string' && typeof value !== 'number')) return;
    const status = String(value).toLowerCase();
    if (events.get(providerMessageId)?.normalizedStatus === NormalizedStatus.DELIVERED) return;
    const normalizedStatus = success.includes(status)
      ? NormalizedStatus.DELIVERED
      : failure.includes(status)
        ? NormalizedStatus.FAILED
        : undefined;
    if (normalizedStatus)
      events.set(providerMessageId, {
        providerId,
        providerMessageId,
        normalizedStatus,
        timestamp: new Date(),
        rawPayload: { status },
      });
  }
  for (const item of Array.isArray(payload) ? payload : [payload]) {
    const r = object(item);
    // A trusted account gateway can also translate a status lookup or aggregate multipart reports.
    if (r.type === 'sms.delivery') {
      if (allowRelay && r.providerId === providerId) emit(r.providerMessageId, r.status, ['delivered'], ['failed']);
      continue;
    }
    switch (providerId) {
      case 'afro-sms':
        emit(r.message_id, r.status, ['delivrd', 'delivered'], undelivered);
        break;
      case 'burst-sms':
        emit(r.message_id, r.status, ['delivered'], ['hard-bounce', 'soft-bounce']);
        break;
      case 'clickatell': {
        const d = object(r.data);
        emit(
          d.apiMessageId ?? r.apiMsgId,
          d.messageStatus ?? r.status,
          ['004', '4'],
          ['005', '5', '007', '7', '008', '8'],
        );
        break;
      }
      case 'cm-telecom': {
        const msg = object(object(r.messages).msg);
        emit(msg.reference, object(msg.status).code, ['2'], ['3']);
        break;
      }
      case 'eazy-sms': {
        const receipt = object(r.receipt);
        if (r.type === 'receipt' && receipt.type === 'ids' && Array.isArray(receipt.messageIds)) {
          for (const id of receipt.messageIds)
            emit(id, receipt.status, receipt.error ? [] : ['delivery'], ['failed', 'error']);
        }
        break;
      }
      case 'gupshup':
        emit(r.externalId, r.eventType ?? r.status, ['delivered'], ['failed', 'expired', 'rejected', 'undelivered']);
        break;
      case 'imedia':
        emit(r.referentId, r.status ?? r.MessageStatus, ['delivered'], ['failed', 'undelivered']);
        break;
      case 'isend-sms': {
        // The send endpoint returns a campaign ID. Only a single SMS lookup result is unambiguous.
        const message = single(r.data);
        if (message.type === 'SMS') emit(r.campaignId, message.status, ['delivered'], ['failed']);
        break;
      }
      case 'isendpro-sms':
        emit(r.tracker, r.statut, ['0'], ['2']);
        break;
      case 'kannel':
        emit(r.reference, r.status, ['1'], ['2']);
        break;
      case 'ring-central':
        if (r.direction === 'Outbound' && r.type === 'SMS')
          emit(r.id, r.messageStatus, ['delivered'], ['sendingfailed', 'deliveryfailed']);
        break;
      case 'ruach-sms':
        emit(r.messageId, r.status, ['delivrd'], undelivered);
        break;
      case 'maqsam':
      case 'mobishastra':
        if (mapping) emit(readField(r, mapping.id), readField(r, mapping.status), mapping.delivered, mapping.failed);
        break;
      case 'sendchamp':
        if (r.service === 'sms' && accepted(r.sms_uid)) {
          emit(r.reference ?? r.sms_uid, r.status, ['delivered'], ['failed', 'rejected', 'expired', 'low funds']);
        }
        break;
      case 'simpletexting':
        emit(object(r.values).messageId, r.type, ['delivery_report'], ['non_delivered_report']);
        break;
      case 'sms-central':
        emit(r.REFERENCE, r.RESULT, ['1'], ['500', '503', '511', '513', '514', '519', '531', '532', '534', '535']);
        break;
      case 'smsmode':
        emit(r.messageId, object(r.status).value, ['delivered'], ['undeliverable', 'undelivered', 'expired']);
        break;
      case 'termii':
        emit(
          r.message_id,
          r.status,
          ['delivered'],
          ['message failed', 'failed', 'dnd active on phone number', 'expired', 'undelivered'],
        );
        break;
      case 'unifonic': {
        const b = object(r.body);
        if (r.eventName !== 'dlr' || r.productName !== 'sms') break;
        const complete =
          (b.submitUnitCount === undefined && b.deliveredUnitCount === undefined) ||
          ((typeof b.submitUnitCount === 'string' || typeof b.submitUnitCount === 'number') &&
            /^[1-9]\d*$/.test(String(b.submitUnitCount)) &&
            b.submitUnitCount === b.deliveredUnitCount);
        emit(b.messageId, b.finalStatus, complete ? ['delivrd'] : [], undelivered);
        break;
      }
    }
  }
  return [...events.values()];
}
export function withSmsReceipts(providerId: string, mock: ProviderMockHandler): ProviderMockHandler {
  return Object.assign(mock, {
    buildWebhookPayload({ providerMessageId, eventType }: ProviderWebhookMockParams) {
      return {
        payload: { type: 'sms.delivery', providerId, providerMessageId, status: eventType },
        headers: { 'content-type': 'application/json' },
      };
    },
  });
}
