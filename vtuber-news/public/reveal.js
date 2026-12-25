// 画面の下にある要素を、見えるところまでスクロールしたときに順に出す。
// JavaScriptが動かない場合や「動きを減らす」設定では、最初から全部表示したまま。
(() => {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const selector = document.currentScript.dataset.targets;
  const show = (element, delay) => {
    element.style.setProperty('--delay', `${delay}ms`);
    element.classList.add('reveal-in');
    element.classList.remove('reveal-wait');
    // 終わったら目印を外して、ホバーの動きと混ざらないようにする
    element.addEventListener('animationend', (event) => { if (event.target === element) element.classList.remove('reveal-in'); });
  };
  const observer = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
      observer.unobserve(entry.target);
      show(entry.target, Math.min(index, 6) * 70);
    });
  }, { rootMargin: '0px 0px -40px' });
  let first = 0;
  document.querySelectorAll(selector).forEach((element) => {
    if (element.getBoundingClientRect().top < innerHeight) show(element, Math.min(first++, 8) * 60);
    else { element.classList.add('reveal-wait'); observer.observe(element); }
  });
  // 印刷やページ内検索で抜け落ちないようにする
  addEventListener('beforeprint', () => document.querySelectorAll('.reveal-wait').forEach((element) => element.classList.remove('reveal-wait')));
})();
