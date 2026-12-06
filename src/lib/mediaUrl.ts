// 에셋 주소를 만드는 유일한 함수 (AGENTS.md 규칙).
// src/assets 아래 파일은 빌드 때 해시 이름이 붙고, 여기서만 그 주소를 돌려준다.
const files = import.meta.glob('../assets/**/*', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export function mediaUrl(name: string): string {
  const url = files[`../assets/${name}`];
  if (!url) throw new Error(`에셋이 없습니다: ${name}`);
  return url;
}
