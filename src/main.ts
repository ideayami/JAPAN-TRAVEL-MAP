import './style.css';
import { renderHome } from './pages/home';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app が見つかりません');

app.innerHTML = `
  <header class="site-header">
    <div class="site-header-inner">
      <a class="site-logo" href="./">JAPAN TRAVEL MAP</a>
      <nav class="site-nav" aria-label="メインナビゲーション">
        <a href="#home-regions">地域から探す</a>
        <a href="#home-categories">ジャンル</a>
        <a href="#home-budget">予算別</a>
        <a href="#home-roadmap">今後の機能</a>
      </nav>
    </div>
  </header>
  <main id="home-root" class="site-main"></main>
  <footer class="site-footer">
    <p>JAPAN TRAVEL MAP — 日本全国お出かけ・観光情報プラットフォーム</p>
    <p>掲載情報は確認できた公式情報を優先し、未確認の項目は「未確認」と表示します。</p>
  </footer>
`;

const homeRoot = document.querySelector<HTMLDivElement>('#home-root');
if (homeRoot) renderHome(homeRoot);
