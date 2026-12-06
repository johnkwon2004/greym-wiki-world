import { openOverlay, closeOverlay, h } from './overlay';
import { api, session } from '../api';

/** 처음 온 방문자: 닉네임만 입력(가입 없음) */
export function openWelcome(onDone: (nick: string | null) => void) {
  const p = h(`<section class="panel welcome" role="dialog" aria-modal="true" aria-label="환영합니다">
    <div class="body">
      <h2>그레이엠 위키 월드에 오신 걸 환영해요</h2>
      <p>사옥을 걸어 다니며 방마다 전시된 업무 지식을 읽어 보세요. 핵심 문서를 읽으면 도장을 받고, 다섯 방의 도장을 모으면 <b>그레이엠 패스</b>가 완성돼요.</p>
      <p>진행도와 방명록에 쓸 <b>닉네임</b>만 정해 주세요. 가입이나 개인정보는 필요 없어요.</p>
      <form class="gb-form">
        <input name="nick" maxlength="12" placeholder="닉네임 (2~12자)" autocomplete="nickname" autofocus aria-label="닉네임" />
        <div class="err" role="alert"></div>
        <div class="gb-row"><button class="btn light skip" type="button">닉네임 없이 둘러보기</button><span class="muted"></span><button class="btn" type="submit">시작하기</button></div>
      </form>
    </div></section>`);
  const form = p.querySelector('form')!;
  const input = p.querySelector('input')!;
  const err = p.querySelector('.err')!;
  const submit = p.querySelector('button[type=submit]') as HTMLButtonElement;
  let finished = false;
  const done = (nick: string | null) => { if (finished) return; finished = true; closeOverlay(); onDone(nick); };
  p.querySelector('.skip')!.addEventListener('click', () => done(null));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nick = input.value.trim();
    if ([...nick].length < 2) { err.textContent = '닉네임은 2자 이상 써 주세요'; return; }
    submit.disabled = true; err.textContent = '';
    try {
      const r = await api.createVisitor(nick);
      session.set(r.token, r.nickname);
      done(r.nickname);
    } catch (x) { err.textContent = (x as Error).message; submit.disabled = false; }
  });
  openOverlay(p, () => { if (!finished) { finished = true; onDone(null); } });
  setTimeout(() => input.focus(), 50);
}
