import { stageApiUpload } from './lib/api-upload.mjs';

console.log(JSON.stringify(stageApiUpload(process.argv[2] ?? 'deploy-package')));
