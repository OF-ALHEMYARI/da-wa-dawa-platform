// نسخة من القواعد بإيميل مالك تجريبي للمحاكي
import { readFileSync, writeFileSync } from 'node:fs';
const rules = readFileSync('firestore.rules', 'utf8');
if (!rules.includes("== 'OWNER_EMAIL'")) throw new Error('لا ترفع firestore.rules وفيها إيميل المالك');
writeFileSync('tests/.rules.generated', rules.replace("== 'OWNER_EMAIL'", "== 'owner@test.com'"));
