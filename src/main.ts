import './style.css';
import { renderHome } from './pages/home';
import { renderMap } from './pages/map';
import { renderEvents } from './pages/events';
import { renderRanking } from './pages/ranking';
import { renderBudget } from './pages/budget';
import { renderAiTravel } from './pages/ai-travel';
import { renderReviews } from './pages/reviews';
import { renderMyList } from './pages/mylist';
import { renderAbout } from './pages/about';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app が見つかりません');

app.innerHTML = `
  <header class="site-header">
    <div class="site-header-inner">
      <a class="site-logo" href="#/">JAPAN TRAVEL MAP</a>
      <nav class="site-nav" aria-label="メインナビゲーション">
        <a href="#/">ホーム</a>
        <a href="#/map">全国観光マップ</a>
        <a href="#/events">イベント</a>
        <a href="#/ranking">ランキング</a>
        <a href="#/budget">予算別プラン</a>
        <a href="#/ai">AI旅行コース</a>
        <a href="#/reviews">口コミ</a>
        <a href="#/mylist">マイリスト</a>
        <a href="#/about">情報・運営方針</a>
      </nav>
    </div>
  </header>
  <main id="page-root" class="site-main"></main>
  <footer class="site-footer">
    <p>JAPAN TRAVEL MAP — 日本全国お出かけ・観光情報プラットフォーム</p>
    <p>掲載情報は確認できた公式情報を優先し、未確認の項目は「未確認」と表示します。</p>
    <p>地図データ: 国土数値情報（行政区域データ）をもとに作成</p>
  </footer>
`;

const root = document.querySelector<HTMLDivElement>('#page-root');

function route(): void {
  if (!root) return;
  if (location.hash.startsWith('#/map')) {
    renderMap(root);
  } else if (location.hash.startsWith('#/events')) {
    renderEvents(root);
  } else if (location.hash.startsWith('#/mylist')) {
    renderMyList(root);
  } else if (location.hash.startsWith('#/about')) {
    renderAbout(root);
  } else if (location.hash.startsWith('#/reviews')) {
    renderReviews(root);
  } else if (location.hash.startsWith('#/ai')) {
    renderAiTravel(root);
  } else if (location.hash.startsWith('#/budget')) {
    renderBudget(root);
  } else if (location.hash.startsWith('#/ranking')) {
    renderRanking(root);
  } else {
    renderHome(root);
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
