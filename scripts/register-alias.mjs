// node에서 "@/..." 경로와 확장자 없는 .ts 가져오기, JSON 가져오기를 풀어 주는 작은 도우미(scripts/seed.ts 전용).
import { register } from "node:module";

register("./alias-hooks.mjs", import.meta.url);
