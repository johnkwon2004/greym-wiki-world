import { api, session } from '../api';
import type { GbEntry } from '../api';
import { openOverlay, panel, h } from './overlay';

const fmt = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function item(e: GbEntry) {
  const el = h(`<div class="gb-item"><div class="who"><span class="n"></span><time></time></div><p></p></div>`);
  el.querySelector('.n')!.textContent = e.nickname;
  el.querySelector('time')!.textContent = fmt(e.createdAt);
  el.querySelector('p')!.textContent = e.message; // 글자로만 넣음(HTML로 해석하지 않음)
  return el;
}

export function openGuestbook(askNickname: () => void) {
  const body = h(`<div>
    <form class="gb-form">
      <textarea maxlength="200" placeholder="다녀간 흔적을 남겨 주세요 (200자, 링크 불가)" aria-label="방명록 글"></textarea>
      <div class="err" role="alert"></div>
      <div class="gb-row"><span class="muted count">0 / 200 · 하루 3건까지</span><button class="btn" type="submit">남기기</button></div>
    </form>
    <div class="gb-list"><p class="muted">불러오는 중…</p></div>
  </div>`);
  const form = body.querySelector('form')!;
  const ta = body.querySelector('textarea')!;
  const err = body.querySelector('.err')!;
  const count = body.querySelector('.count')!;
  const btn = body.querySelector('button[type=submit]') as HTMLButtonElement;
  const list = body.querySelector('.gb-list')!;
  if (!session.token) {
    form.innerHTML = '';
    const b = h(`<button class="btn" type="button">닉네임 정하고 방명록 쓰기</button>`);
    b.addEventListener('click', askNickname);
    form.append(b);
  }
  ta.addEventListener('input', () => { count.textContent = `${[...ta.value].length} / 200 · 하루 3건까지`; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = ta.value.trim();
    if (!msg) { err.textContent = '내용을 써 주세요'; return; }
    btn.disabled = true; err.textContent = '';
    try {
      const r = await api.writeGuestbook(msg);
      ta.value = ''; count.textContent = `0 / 200 · 오늘 ${r.left}건 더 쓸 수 있어요`;
      list.querySelector('.muted')?.remove();
      list.prepend(item(r.entry));
    } catch (x) { err.textContent = (x as Error).message; }
    finally { btn.disabled = false; }
  });
  openOverlay(panel('방명록', '<span class="room-tag">로비</span>', body));
  api.guestbook().then((r) => {
    list.innerHTML = '';
    if (!r.entries.length) list.append(h(`<p class="muted">아직 글이 없어요. 첫 글을 남겨 주세요!</p>`));
    for (const e of r.entries) list.append(item(e));
  }).catch((x) => { list.innerHTML = ''; list.append(h(`<p class="err"></p>`)); list.querySelector('.err')!.textContent = (x as Error).message; });
}
