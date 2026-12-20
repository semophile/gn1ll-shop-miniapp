import { UUID, fail } from './core.js';
function invalid(message) { fail(message); }
function text(value, max, required = false) {
    if (value == null && !required)
        return "";
    if (typeof value !== "string" || value.length > max)
        invalid("Некорректное текстовое поле");
    const cleaned = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
    if (required && !cleaned)
        invalid("Заполните обязательные поля");
    return cleaned;
}
function measure(value, min, max, optional = false) {
    if (optional && (value === "" || value == null))
        return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
        invalid("Проверьте мерки: значение вне допустимого диапазона");
    return value;
}
export function validateOrder(b) {
    if (!UUID.test(b.requestId || ""))
        invalid("Некорректный ID запроса");
    if (!["brand", "custom"].includes(b.type))
        invalid("Выберите тип заказа");
    const contact = text(b.contact, 100, true);
    if (!/^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(contact) && !/^https:\/\/t\.me\/[a-zA-Z][a-zA-Z0-9_]{4,31}\/?$/.test(contact))
        invalid("Укажите Telegram в формате @username или https://t.me/username");
    const modelId = b.modelId || null;
    if (modelId !== null && (typeof modelId !== "string" || !UUID.test(modelId)))
        invalid("Некорректная модель");
    const modelText = text(b.modelText, 500), description = text(b.description, 4000, b.type === "custom");
    if (b.type === "brand" && !modelId && !modelText)
        invalid("Выберите модель или укажите её название/ссылку");
    if (!Array.isArray(b.referencePaths) || b.referencePaths.length > 4 || new Set(b.referencePaths).size !== b.referencePaths.length || b.referencePaths.some((p) => typeof p !== "string" || p.length > 180))
        invalid("Можно добавить до 4 референсов");
    return { request_id: b.requestId, type: b.type, waist: measure(b.waist, 20, 100), length: measure(b.length, 50, 150), height: measure(b.height, 100, 230, true), hips: measure(b.hips, 50, 200, true), model_id: modelId, model_text: modelText, description, contact, reference_paths: b.referencePaths };
}
export function imageFormat(bytes, mime) {
    const ascii = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
    let format = "";
    if (bytes.length >= 33 && bytes[0] === 137 && ascii(1, 4) === "PNG" && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10 && ascii(12, 16) === "IHDR" && ascii(bytes.length - 8, bytes.length - 4) === "IEND") {
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), w = v.getUint32(16), h = v.getUint32(20);
        if (w > 0 && h > 0 && w <= 12000 && h <= 12000 && w * h <= 40000000)
            format = "image/png";
    }
    else if (bytes.length >= 20 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) {
        // JPEG must contain a valid start-of-frame segment with bounded dimensions.
        for (let i = 2; i < bytes.length - 9;) {
            if (bytes[i] !== 255)
                break;
            const marker = bytes[i + 1];
            if (marker === 218)
                break;
            if (marker === 216 || marker === 217) {
                i += 2;
                continue;
            }
            const len = (bytes[i + 2] << 8) | bytes[i + 3];
            if (len < 2 || i + 2 + len > bytes.length)
                break;
            if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
                const h = (bytes[i + 5] << 8) | bytes[i + 6], w = (bytes[i + 7] << 8) | bytes[i + 8];
                if (w > 0 && h > 0 && w <= 12000 && h <= 12000 && w * h <= 40000000)
                    format = "image/jpeg";
                break;
            }
            i += 2 + len;
        }
    }
    else if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP" && ["VP8 ", "VP8L", "VP8X"].includes(ascii(12, 16))) {
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (v.getUint32(4, true) + 8 === bytes.length)
            format = "image/webp";
    }
    if (!format || format !== mime)
        invalid("Загрузите настоящее изображение JPG, PNG или WEBP");
    return { mime: format, extension: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[format] };
}
