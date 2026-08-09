import { pthToOnnx } from 'rvc-onnx-web';
import { readFileSync, writeFileSync } from 'fs';

async function convert() {
    console.log("Loading Johnny Silverhand .pth model...");
    const pthBuffer = readFileSync('JohnnyReeverhands/JohnnyReeverhands_385e_29645s.pth');
    
    console.log("Converting to ONNX format...");
    const { onnxBuffer } = await pthToOnnx(pthBuffer, { opsetVersion: 17 });
    
    writeFileSync('/home/gabdalfy/ai/piper/johnny.onnx', Buffer.from(onnxBuffer));
    console.log("SUCCESS! Saved model to: /home/gabdalfy/ai/piper/johnny.onnx");
}

convert().catch(console.error);
