/**
 * 情報・運営方針（Phase 8）。原案: Claude（2026-12-17）。
 */
import { el, STATUS_LABELS } from './shared';

const STATUS_DESCRIPTIONS = {
  official: '施設や自治体などの公式情報をもとにした情報です。確認日とURLを記録します。',
  verified: '運営者が出典を確認した情報です。確認日とURLを記録します。',
  community: '利用者から寄せられた情報です。公式の確認はしていません。',
  estimated: '推定を含む情報です。実際と異なる場合があります。',
  unverified: '確認できていない情報です。',
  expired: '古くなった可能性がある情報です。APIのスポット検索の対象から外します。',
} as const;

function block(title: string, items: string[]): HTMLElement {
  const node = el('section', 'card about-block');
  const list = el('ul', 'about-list');
  list.append(...items.map((text) => el('li', '', text)));
  node.append(el('h3', 'about-heading', title), list);
  return node;
}

export function renderAbout(container: HTMLElement): void {
  const root = el('section', 'about-page');
  root.append(
    el('h2', '', '情報・運営方針'),
    block('サービス概要', [
      'JAPAN TRAVEL MAPは、日本全国の観光情報を地図や一覧で探せる無料のサービスです。',
      'マイリストや保存したプランは、このブラウザ内に保存します。',
      '掲載スポットは順次追加するもので、全国の施設を網羅してはいません。',
      '2026年12月17日時点で26,484件を掲載しています。',
    ]),
    block('情報の出典と確認方針', [
      '公式情報を優先します。',
      '確認できていない項目は推測で埋めず、「未確認」と表示します。',
      '料金や営業時間を確定情報として扱うのは、出典と確認日がある場合です。',
      '確認日より後に内容が変わることがあります。訪問前に公式情報を確認してください。',
      'データを取得できない場合は、サンプルデータを表示することがあります。',
    ]),
  );

  const statuses = el('section', 'card about-block');
  const definitions = el('dl', 'about-definitions');
  for (const [key, description] of Object.entries(STATUS_DESCRIPTIONS)) {
    const term = el('dt', '', STATUS_LABELS[key as keyof typeof STATUS_DESCRIPTIONS]);
    term.append(el('span', 'about-code', key));
    definitions.append(term, el('dd', '', description));
  }
  statuses.append(el('h3', 'about-heading', '情報状態の定義'), definitions);

  const map = block('地図データの出典', [
    '「国土数値情報（行政区域データ）」（国土交通省）を加工して作成しています。',
    '表示の都合で形状を簡略化し、一部の離島を省略しています。境界の厳密な確認には使えません。',
  ]);
  const link = el('a', 'about-link', '国土数値情報ダウンロードサイト');
  link.href = 'https://nlftp.mlit.go.jp/ksj/';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  map.append(link);

  root.append(
    statuses,
    map,
    block('観光スポットデータの出典', [
      '観光スポットの多くは OpenStreetMap（© OpenStreetMap contributors、ODbLライセンス）の登録情報をもとにしています。',
      '営業時間・料金は、OpenStreetMapに登録がある場合にその値を表示し、登録がない場合は「未確認」と表示します。',
      '情報状態が「コミュニティ情報」のスポットは、公式確認をしていません。訪問前に公式情報を確認してください。',
    ]),
    block('口コミの投稿ルールと承認制', [
      '個人情報、誹謗中傷、虚偽の内容、宣伝などのスパムは投稿できません。',
      '投稿は「確認待ち」となり、管理者が承認したものだけを公開します。',
      '確認のため、投稿内容を外部のAIサービスに入力する場合があります。AIの判定は参考で、公開の判断は管理者が行います。',
      '公開中の口コミは通報できます。',
      '迷惑投稿対策のため、IPアドレスはハッシュ化して記録します。',
      '口コミは投稿者個人の感想です。承認は内容が事実であることを保証しません。',
    ]),
    block('予算別プランの注意', [
      '交通費・食事代・宿泊費は、このサイトが置いた仮の目安で、調査に基づく実勢価格ではありません。',
      '料金が未確認の入場料は、合計に含めません。',
    ]),
    block('AI旅行コースの注意', [
      'このサイトからAIを直接呼び出すことはありません。作成した指示文を、利用者がAIサービスに貼り付けます。',
      '指示文では、登録スポットだけを使い、未確認の情報は「未確認」と書くよう求めています。ただし、AIが従うとは限りません。',
      '貼り付けられた回答は「AI参考」で、このサイトは内容を確認していません。',
      '出発地などの入力内容は指示文に含まれます。自宅の住所などの個人情報は入力しないでください。',
    ]),
    block('無料運用の方針', [
      '有料APIと有料ライブラリは使いません。',
      'Cloudflareの無料枠などで運用するため、枠を超えると一部の機能が停止することがあります。',
    ]),
    block('情報の訂正・お問い合わせ', [
      '掲載情報の誤りや古くなった情報を見つけた場合は、GitHubのIssuesからお知らせください。確認のうえ修正します。',
      '個人情報や非公開の情報は書き込まないでください。',
    ]),
    block('免責事項', [
      '掲載情報の正確性、完全性、最新性は保証しません。',
      '料金、営業時間、定休日、開催状況、交通状況は、必ず公式情報で確認してください。',
      '掲載内容の利用によって生じた損害について、運営者は法令で認められる範囲で責任を負いません。',
      'サービスの内容は、予告なく変更・停止することがあります。',
    ]),
  );
  const contact = el('a', 'about-link', 'GitHub Issues（訂正・お問い合わせ）');
  contact.href = 'https://github.com/ideayami/JAPAN-TRAVEL-MAP/issues';
  contact.target = '_blank';
  contact.rel = 'noopener noreferrer';
  root.append(contact);
  container.replaceChildren(root);
}
