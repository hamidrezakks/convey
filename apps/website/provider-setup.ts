// Steps specific to each enabled adapter. The generator adds the credential table and request.
export const setup: Record<string, string> = {
  'afro-sms':
    'Use an AfroMessage bearer token and a verified sender name on the default short code. The sender field is the name, not the identifier UUID.',
  'burst-sms':
    'Pair the Burst SMS (Kudosity) API key and secret for HTTP Basic authentication. Set a default sender on the account before using the TransmitSMS endpoint.',
  clickatell:
    'Use a Clickatell REST integration that issues a bearer authorization token for the X-Version 1 message endpoint. A Platform API key for a different endpoint will not work.',
  'cm-telecom':
    'Copy the Gateway product token from CM.com and choose a permitted originator. The adapter restricts the message to the SMS channel.',
  gupshup:
    'Use the Enterprise SMS account user ID, password and preconfigured sender mask. Check the sender and template requirements for your destination before sending.',
  'isend-sms':
    'Use the API token from www.isendsms.com and the numeric record ID of a single sender. This endpoint returns a campaign ID. Convey submits one recipient per campaign and disables recurrence.',
  'isendpro-sms':
    'Supply the iSendPro keyid and approved emetteur. Use the REST JSON account for single messages. The adapter checks the individual destination code even on HTTP 200.',
  kannel:
    'Expose your trusted smsbox sendsms endpoint behind HTTPS and configure a dedicated sendsms-user. Supply the full URL ending in /sendsms without credentials or query parameters. Forward the X-Kannel headers to smsbox.',
  maqsam:
    'Use an SMS-enabled Maqsam account. Pair the access key ID with its secret and copy the approved sender name. The v2 SMS endpoint uses HTTP Basic authentication.',
  mobishastra:
    'Select an account on the mshastra.com JSON gateway and copy the registered sender ID. Provide plain text. Convey encodes non-ASCII content as hexadecimal Unicode for this endpoint.',
  'ring-central':
    'Create a JWT-enabled app with SMS permission. Authorize the sending extension, use a number assigned to it and set the server URL to https://platform.ringcentral.com without a trailing slash. Convey exchanges the JWT before submission.',
  sendchamp:
    'Generate a Sendchamp public API key, approve your sender name and choose dnd, non_dnd or international for the route. Match the route to your recipient country.',
  simpletexting:
    'Use a SimpleTexting v2 bearer token and an account phone number enabled for outbound SMS. The request uses single SMS mode, so keep the text within one segment.',
  'sms-central':
    'Create credentials for the Australian SMS Central gateway. Use shared for the shared number pool or supply an originator assigned to the account.',
  smsmode:
    'Create a REST SMS channel key and select an approved sender. Put the raw key in SMSMODE_ACCESS_TOKEN. Convey supplies the X-Api-Key header.',
  termii:
    'Check that your Termii dashboard uses the v3.api.termii.com base URL and enable an approved sender ID on the generic route. Use the account API key for the Switch SMS endpoint.',
  unifonic:
    'Create an SMS application and copy its AppSid. Select a sender ID approved for that application and the target country. Supply the exact registered name.',
  'eazy-sms':
    'In Spotler Message, copy the API key and the full channel ID from your SMS channel. Include the @sms.eazy.im suffix, for example account@sms.eazy.im. Leave the optional sender blank to use the channel default, or set an approved sender ID. Pass an international phone number as the recipient. Convey builds the SMS contact address.',
  imedia:
    'Confirm with your iMedia account contact that your account uses the Mobile Branding SMSBrandname endpoint at api.mobilebranding.vn. Request a token and an approved brand name for that service. Set IMEDIA_TOKEN and IMEDIA_SENDER_ID. Legacy username and password fields cannot authenticate this request. The protocol follows a public integration reference. Confirm its details with iMedia before using production credentials.',
  'ruach-sms':
    'Copy the paired API key and client ID from the Ruach developer settings and register your sender ID. This adapter uses the Notify v2 endpoint at app.notify.ng. Give Convey one international phone number. It removes the leading plus, enables Unicode for non-ASCII text and checks for a zero error code and one message ID.',
  ses: 'Choose the SES region where your sender identity is verified. Grant the sending identity ses:SendEmail and use its access key pair. Check recipient restrictions if the account is still in the SES sandbox.',
  sendgrid:
    'Authenticate the sending domain or verify a sender. Create an API key with Mail Send access. Keep the event verification key separate from the key used to send.',
  resend:
    'Verify the sending domain in Resend and create a sending key for it. Use a From address on that domain. Check the domain and key scope together if the first request is rejected.',
  mailgun:
    'Select a verified Mailgun domain and a sender on it. Supply the bare domain, without an HTTPS prefix. Use the sending API key for outbound mail and keep webhook verification separate.',
  postmark:
    'Select the Postmark server that owns your message stream. Copy its server token and choose a verified sender signature or an address on a verified domain.',
  brevo:
    'Register the From address in Brevo and authenticate its domain. Generate a REST API key for the same account. Keep SMTP credentials separate.',
  mailjet:
    'Choose the Mailjet account or subaccount that owns the sender. Verify the address there and copy both halves of the API key pair from that account.',
  sparkpost:
    'Verify a sending domain and create a key with Transmissions access. Check the account region before selecting an endpoint.',
  mandrill:
    'Enable transactional email for your account, verify the sending domain in Mandrill and generate a transactional API key for the sender.',
  mailersend:
    'Verify the sender domain in MailerSend. Issue a token that can send for that domain and choose a matching From address.',
  nodemailer:
    'Choose an SMTP relay reachable from the Convey worker. Match the port to the relay’s TLS mode. For authenticated SMTP, supply both the username and password. Confirm the relay accepts your From address.',
  plunk:
    'Connect the sender domain to the Plunk project and choose a verified address. Copy the project’s secret API key for server use.',
  mailtrap:
    'Choose the Mailtrap environment first. Pair the API token with its sending domain. If testing with an inbox, confirm the inbox and endpoint before using a real recipient.',
  anypost:
    'Prepare the receiving mail gateway and an authorization token it accepts. Use its full submission endpoint and a sender allowed by that gateway.',
  braze:
    'Select the app in your workspace and copy its identifier and cluster endpoint. Give the REST API key messages.send access in that workspace.',
  emailjs:
    'Connect an email service and create a template for it. Match the template variables to the adapter request and copy both IDs from the same account as your public key.',
  'infobip-email':
    'Select a verified email sender and a key with email access. Use your account’s base URL without the email API path.',
  'infobip-sms':
    'Enable SMS on the account and create a key with SMS access. Include the scheme in the account URL and omit the /sms/2/text/advanced path. Check your approved sender before delivery.',
  netcore:
    'Authenticate a sending domain in Netcore and obtain the email API key for it. Choose a From address on that domain.',
  outlook365:
    'Select an app registration in the mailbox tenant. Grant it permission to send mail for the intended mailbox. Copy the client secret value and identify the sender by its user principal name.',
  twilio:
    'Select an SMS-capable number and copy the Account SID and Auth Token from its owning account or subaccount. Use the number in international format with a leading plus sign.',
  nexmo:
    'Use the Vonage API key and secret together. Choose a virtual number or sender ID permitted in the destination country. Convey uses the provider ID nexmo.',
  plivo:
    'Choose a Plivo SMS sender and copy the Auth ID and token from the account that controls it. Confirm the sender can reach your test destination.',
  sinch:
    'Select the SMS service plan and copy its ID and corresponding API token. Assign an originator to that plan and check its destination coverage.',
  telnyx:
    'Assign the sending number to a messaging profile and use its international number. Create an API v2 key. Keep the webhook verification public key separate.',
  bandwidth:
    'Associate a sending number with your messaging application. Collect the account and application IDs and generate an API user and password for that account.',
  'africas-talking':
    'Choose the sandbox or live account and pair its username with its own API key. Supply the registered sender if your route requires one.',
  sns: 'Choose the SNS region and an access key pair authorized to publish SMS. Check the regional SMS sandbox and spending limits before testing.',
  'azure-sms':
    'Select the Communication Services resource that owns the SMS number. Copy its connection string in full and use the assigned number as the sender.',
  'brevo-sms':
    'Enable SMS on the Brevo account and choose an approved sender label. Use the SMS API key and sender fields even if email is already configured.',
  'bulk-sms':
    'Create a BulkSMS API token and save its ID and secret together. Replace both values when rotating the token.',
  cequens:
    'Select the SMS account and register a sender name for the target route. Generate a key for that account and preserve the exact sender spelling.',
  clicksend:
    'Choose the ClickSend user that will send SMS. Pair the username with its API key and configure the From value allowed on your route.',
  firetext:
    'Obtain a Firetext REST API key and register an alphanumeric sender. Keep the From value within the 11-character limit.',
  'forty-six-elks':
    'Copy the API username and password from the same 46elks account. Choose a permitted alphanumeric sender for the destination.',
  'generic-sms':
    'Prepare an HTTPS gateway that accepts the adapter’s JSON payload and authorization header. Supply the authentication token even if the console labels it optional. Check the expected sender ID with the gateway.',
  messagebird:
    'Create a MessageBird access key for the intended environment. Select an originator permitted for the destination and preserve its formatting.',
  sms77:
    'Create an SMS API key in the sending account and use an approved sender label or number. Check the exact From value on the first received message.',
  fcm: 'Choose the Firebase project used by the client app. Authorize a service account for Cloud Messaging and supply the entire JSON file as one string, preserving the escaped newlines in private_key. Match project_id to FCM_PROJECT_ID.',
  apns: 'Collect the APNs signing key, key ID and team ID. Pass the raw multiline .p8 contents and the app bundle ID. Set APNS_PRODUCTION to false for a sandbox device token or true for a production token.',
  'one-signal':
    'Select the OneSignal app where the test device is subscribed. Copy its app ID and REST API key together. Check that the subscription belongs to this app.',
  expo: 'Create an Expo access token for the account with access to the project. Convey requires the token during setup. Test with an Expo push token issued to the app.',
  'pusher-beams':
    'Select the Beams instance used by the client SDK. Copy the instance ID and primary secret. Confirm the test device is registered on that instance.',
  pushpad:
    'Choose the Pushpad project for your site origin. Obtain a token authorized for it and register a test browser subscription on that origin.',
  appio:
    'Select the Appio application that owns the test device registration. Copy the application ID and issue a key with access to that application.',
  'whatsapp-business':
    'Select the sending phone number under the WhatsApp business account. Record both IDs separately. Create a system user token with whatsapp_business_messaging access and choose a separate webhook verification token.',
  'twilio-whatsapp':
    'Enable the WhatsApp sender in the Twilio account that owns the credentials. Prefix the sender with whatsapp: followed by the international number, for example whatsapp:+12025550123.',
  'cequens-whatsapp':
    'Choose the registered WhatsApp phone number and issue a key for that account’s WhatsApp channel. Check that the intended template is approved for the sender.',
  slack:
    'Install the app with chat:write access and invite the bot to a test channel. Use its bot token and copy the channel ID. Keep the signing secret for interactive callbacks separate.',
  discord:
    'Create an incoming webhook in the target Discord channel and copy the full URL including its token. Use a private test channel to verify routing.',
  telegram:
    'Create a bot with BotFather. Start a test conversation or add the bot to a channel where it can post. Record the chat ID if you want a default destination.',
  msteams:
    'Create a webhook receiver for the intended Teams channel. Store the entire generated endpoint including its query string and confirm the receiver accepts the adapter payload.',
  mattermost:
    'Create a bot account and add it to the destination channel. Generate a personal access token for the bot and pair it with the server URL and channel ID.',
  line: 'Select the LINE messaging channel and issue a channel access token. Copy the channel secret from the same channel for webhook verification.',
  getstream:
    'Choose the Stream app that contains the recipient users. Copy the app ID and matching API key and secret. Keep the secret on the server.',
  'grafana-on-call':
    'Create an incoming integration on a test escalation route. Copy its webhook endpoint and review the escalation chain before sending any alert.',
  'rocket-chat':
    'Create a dedicated Rocket.Chat user and join the destination room. Pair its user ID with its authentication token on the same server.',
  ryver:
    'Choose the target forum or topic and create an incoming webhook there. Store the complete URL and verify which conversation receives the first test.',
  sendblue:
    'Generate a Sendblue key pair for the account that owns your sender. Copy the key ID and secret together and verify the destination with a test contact.',
  'webex-messaging':
    'Add the Webex bot to the destination space. Record the space’s room ID and use the access token for that bot.',
  zulip:
    'Create a bot in the target organization and subscribe it to the test stream. Use the organization URL, bot email and API key from the same bot profile.',
  pagerduty:
    'Create an events integration on a test service and copy its routing key. Check the service escalation policy before triggering an incident. The optional account token is for reads.',
  opsgenie:
    'Choose an API integration routed to a test team. Copy the integration key and match the region to your account before creating an alert.',
  grafana:
    'Prepare a test Alertmanager receiver and check its notification policy. Use its HTTP endpoint and supply a bearer token if the receiver requires authentication.',
};
for (const channel of ['email', 'push', 'chat', 'tool']) {
  setup[`${channel}-webhook`] =
    `Create a private HTTPS receiver for ${channel} events. Compare its expected JSON with the adapter transformer and configure the same signing secret on both sides if you enable signing. Test with synthetic data.`;
}

export const smsReceiptSetup: Record<string, string> = {
  'afro-sms':
    'Set `AFROSMS_RECEIPT_URL` to your gateway. Forward `message_id` and `status` from the [AfroMessage callback](https://afromessage.com/developers). `DELIVRD` confirms delivery and `UNDELIV` signals failure.',
  'burst-sms':
    'Set `BURST_SMS_RECEIPT_URL` for `dlr_callback`. Forward `message_id` and `status` from [Kudosity](https://developers.kudosity.com/reference/webhooks-1). Convey recognizes `delivered`, `hard-bounce` and `soft-bounce`.',
  clickatell:
    'Enable REST delivery notifications. Forward `data.apiMessageId` and `data.messageStatus`. Code `004` means handset delivery. `003` remains pending.',
  'cm-telecom':
    'Enable [JSON status reports](https://developers.cm.com/messaging/docs/incoming-status-report) on the Gateway product. Preserve `messages.msg.reference` from the send and `messages.msg.status.code` (2 delivered, 3 failed).',
  'eazy-sms':
    'Enable [receipt events](https://developers.eazy.im/) on the SMS channel. Forward `type=receipt` with `receipt.type=ids`, `receipt.messageIds` and `receipt.status`. A delivery report uses `delivery`.',
  gupshup:
    'Enable [real-time delivery reports](https://docs.gupshup.io/docs/real-time-delivery-reports) for the sending account. Forward `externalId` and `eventType` (`DELIVERED` or `FAILED`). Preserve IDs as strings in JSON batches.',
  imedia:
    'Request the callback from your Mobile Branding account contact. Confirm that `referentId` matches the send response and `status` or `MessageStatus` carries delivered, failed or undelivered. This mapping comes from a [public integration](https://github.com/novuhq/novu/blob/next/packages/providers/src/lib/sms/imedia/imedia.provider.ts).',
  'isend-sms':
    'Convey requests delivery reports. Your gateway must [query messages](https://www.isendsms.com/docs/api) with `GET /api/v1/messages?campaign=ID` and your bearer token. Send `{"campaignId":"ID","data":[{"type":"SMS","status":"Delivered"}]}` only after checking the campaign has one matching SMS. Use `Failed` for a terminal failure. Convey does not poll your account.',
  'isendpro-sms':
    'Register the [iSendPro receipt URL](https://www.isendpro.com/api-sms/doc-api-sms-isendpro.pdf). Echo the submitted `tracker` and forward `statut` (0 success, 2 failure). Return the acknowledgement required by iSendPro from your gateway.',
  kannel:
    'Set `KANNEL_RECEIPT_URL` to the gateway and enable [Kannel DLRs](https://www.kannel.org/download/kannel-userguide-snapshot/userguide.html) on your SMSC. Convey sets mask 3 and adds `reference` and `status=%d` to the URL. Forward the query values (1 delivered, 2 failed). Without the URL the submission has no correlation ID.',
  maqsam:
    'Confirm that your account can POST terminal SMS delivery reports. The [Maqsam API index](https://maqsam.com/apis) does not document their format. Configure `CONVEY_SMS_RECEIPT_MAP_MAQSAM` from your account samples. The ID field must echo `message.identifier` from the SMS send response.',
  mobishastra:
    'Register a delivery report POST and check that `message_id` echoes the original send `msg_id`. The built-in parser follows the [open-source Go callback model](https://github.com/hekimapro/mobishastra/blob/8a8f948291a1b5df440a9ab8f484878dfe5f81f5/models.go#L77-L84) and [status handling](https://github.com/hekimapro/mobishastra/blob/8a8f948291a1b5df440a9ab8f484878dfe5f81f5/client.go#L512-L526). A JSON example is `{"message_id":"001234","dlr_status":"DELIVRD"}`. Convey also accepts URL-encoded form fields. `DELIVRD` and `delivered` confirm delivery. `UNDELIV`, `undelivered`, `expired` and `failed` signal failure. `DLR_NOT_RECV` and unknown values leave the current state unchanged. Verify the format against your [delivery panel](https://www.mobishastra.com/web-sms-panel.php). Leave `CONVEY_SMS_RECEIPT_MAP_MOBISHASTRA` unset unless your account uses different fields or codes.',
  'ring-central':
    'Subscribe to [message store events](https://developers.ringcentral.com/guide/notifications/event-filters/batch-messages). Fetch the updated message record and forward `direction=Outbound`, `type=SMS`, `id` and `messageStatus`. Use `Delivered`, `SendingFailed` or `DeliveryFailed`. A change notification alone cannot establish delivery.',
  'ruach-sms':
    'Configure the [Ruach delivery report callback](https://docs.ruachnet.com/api-reference/webhooks/delivery-reports). Forward the GET parameters `messageId` and `status` (for example `DELIVRD` or `UNDELIV`).',
  sendchamp:
    'In Account Settings → APIs and Webhooks, register the [SMS webhook](https://sendchamp.readme.io/reference/webhook). Convey expects `service=sms`, `sms_uid`, `status` and the echoed `reference`. The [send response](https://sendchamp.readme.io/reference/send-sms-api) supplies `data.reference` or `data.id`. If the webhook omits the reference, Convey matches `sms_uid`. [Delivered](https://sendchamp.readme.io/reference/sms-status) confirms delivery. Failed, rejected, expired and low funds signal failure. Sent and pending remain intermediate. Earlier sends recorded with only a business ID cannot be matched safely.',
  simpletexting:
    'Subscribe to delivery and non-delivery reports. Forward `type` (`DELIVERY_REPORT` or `NON_DELIVERED_REPORT`) and `values.messageId`. Ignore outgoing-message notifications.',
  'sms-central':
    'Configure [SMS Central delivery receipts](https://www.smscentral.com.au/wp-content/uploads/SMS-Central-API-Reference-V3.2-February-2015.pdf#page=30) on the account. Preserve `REFERENCE` and `RESULT`. Code 0 is pending, 1 delivered and 503 expired. Aggregate all parts before forwarding a final result.',
  smsmode:
    'Set `SMSMODE_RECEIPT_URL` for `callbackUrlStatus`. Forward `messageId` and `status.value` from [smsmode](https://developers.smsmode.com/sms/v1). `DELIVERED_TO_NETWORK` is intermediate. `DELIVERED` confirms delivery.',
  termii:
    'Enable [Termii delivery events](https://developers.termii.com/events-and-reports). Verify `X-Termii-Signature` at your gateway and forward `message_id` and `status`, such as `Delivered` or `Message Failed`.',
  unifonic:
    'Configure [Unifonic SMS delivery reports](https://docs.unifonic.com/articles/products-documentation/receiving-delivery-status-via-webhook/). Preserve `eventName=dlr`, `productName=sms` and the body fields `messageId`, `finalStatus`, `submitUnitCount` and `deliveredUnitCount`. Confirm all units were delivered.',
};
