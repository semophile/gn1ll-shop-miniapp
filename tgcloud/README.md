# Telegram Serverless backend

Only SDK imports and relative project JS modules; no npm/runtime secrets.
Schema is separate from deployment: push modules, then run CLI migrate.
Published on Telegram Serverless at https://app8855400728.tgcloud.ai/.

gateway endpoint input: {path,method:"GET"|"POST"|"PUT"|"PATCH"|"DELETE",body:{...}}.
ctx.initData.user is verified by the platform; administrator IDs 839767456 and1422101144.
EndpointError parameters include {code,status}; transport maps business errors to400 per platform.
Catalog requires a platform-authenticated Mini App session.

Existing API semantics retained:
GET /catalog; POST /admin/session; GET/POST /admin/products; PUT/DELETE /admin/products/:id; PUT /admin/settings;
POST /admin/upload; POST/DELETE /orders/upload; POST /orders; GET /admin/orders?offset=0; PATCH /admin/orders/:id.
Products include salePrice and sale_price compatibility. Blank/null removes a discount, valid values0<=salePrice<price.
Orders keep unique user/requestId, validation and per-user limits5submit/hour24refuploads/hour. Save precedes notifications; replays do not notify.

Images:
POST uploads accept body.image={name,type,data} or direct body={name,type,data}.
data is standard padded base64; MIME/signature checks JPEG PNG WebP. Admin product maximum8MiB, private ref maximum5MiB.
Product response {url:"tgfile:UUID"}. Reference response {path:UUID,previewUrl:"tgfile:UUID"}.
Chunked transport (recommended; avoids platform request/response size limits):
POST /uploads/begin {name,type,size:bytes,private:boolean} returns {id}; public uploads require admin.
POST /uploads/:id/chunks {index,data} accepts exactly262144base64 chars per chunk, except the last, max44chunks.
POST /uploads/:id/finish validates complete image bytes and returns the same product/reference response above.
Chunks are immutable/idempotent, upload expiry1h; begin cleans stale uploads/chunks. Concurrent finish is idempotent.
GET /files/:UUID returns {data:base64,type} for <=262144base64chars, otherwise {type,chunked:true,chunks:N}.
GET /files/:UUID/chunks/:index returns {data}; frontend joins all chunks before decoding.
All callers may view public product images; private files only owner or admins on every metadata/chunk request.
Frontend resolves tgfile via gateway and builds a browser Blob/data URL. It must keep original tgfile strings in product data.
Private references are not public HTTP URLs or signed URLs. Order admin references are {path,url:"tgfile:UUID"}.
DELETE reference only owner and only before attachment to a durable order.
Notifications use SDK api + InputFile bytes, never public media URLs or token endpoints.

Operator import:
lib/migrate default({products,settings,orders,files?}) is CLI-only, never reachable through gateway.
Accepts legacy export products raw rows, settings:[{id,data}], orders raw rows. IDs and timestamps preserved; salePrice normalized.
No notifications on import. files optional {id,ownerId,private,type,name,data,size,created_at}.
Rewrite legacy media/reference links to migrated tgfile/file IDs before import.
Repeated migration upserts products/settings; duplicate orders/files skipped. No row deletion.
Do not expose lib/migrate as an endpoint.

Native handler responds in private chats to/start,/shop,/admin with app8855400728.tgcloud.ai. Admin command ACL enforced.

Local verification:
node --check every JS passed.
Actual SQLite integration using mock sdk passed catalog/import, ACL, discount lifecycle, private image ACL,
image spoof rejection, durable order/SDK notification stubs, idempotency, attached reference retention,status and pagination.
No real Telegram messages sent by tests.

Platform verification (2026-10-24): SQLite indexes and conflict handling, admin ACL,
private reference ACL, ordinary image and exact 8 MiB chunk upload/read passed.
Downloaded bytes matched the original SHA-256; QA files were cleaned up.
Import preserved four demo products, settings and one existing order.
Phone launch and physical haptics are not covered by these checks.

