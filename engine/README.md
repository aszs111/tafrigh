# محرك «تفريغ على الجهاز»

ملفات هذا المجلد من مشروع [tinyasr](https://github.com/dkaraush/tinyasr) (الإيداع `39021c5372df3d311c9968583c60331e03ab097b`)، منقولة دون تعديل:

- `tinyasr.wasm` و`tinyasr-relaxed.wasm`: المحرك
- `ar.tzf.gz`: نموذج العربية (الفصحى و11 لهجة)
- `silero_vad.onnx.gz`: كاشف الكلام [Silero VAD](https://github.com/snakers4/silero-vad) برخصة MIT

و`worker.js` كُتب لتطبيق «تفريغ» لتشغيل المحرك في الخلفية.

الرخصة: GPL-3.0 أو أحدث، ونصها في `LICENSE`. والشفرة المصدرية للمحرك في مستودعه أعلاه.
دُرّب النموذج أساسًا على [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) (CC BY 3.0).
