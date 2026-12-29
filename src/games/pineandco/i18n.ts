/**
 * Pine & Co! (Gangnam Head-to-Head Bartender Race) translations (see engine/i18n.ts).
 */
import type { Dicts } from '../../i18n/lang';
import { gameTranslator } from '../engine/i18n';

export const DICTS: Dicts = {
  ko: {
    'Pine & Co': '파인앤코',
    'Seoul Rush': '서울 러시',
    'VS BOT': '봇 대결',
    'LIVE 1V1': '실시간 1:1',
    'Take a Shot!': '건배! 한 잔',
    'Introduce Game': '게임 소개',
    'Ready to Pour': '준비 완료',
    'Back to Bar': '바로 돌아가기',
  },
  ja: {
    'Pine & Co': 'パイン＆コー',
    'Seoul Rush': 'ソウルラッシュ',
    'VS BOT': 'BOT対戦',
    'LIVE 1V1': 'ライブ1v1',
    'Take a Shot!': '乾杯ショット！',
    'Introduce Game': 'ゲーム紹介',
    'Ready to Pour': '準備OK',
    'Back to Bar': 'バーへ戻る',
  },
  he: {
    'Pine & Co': 'פיין אנד קו',
    'Seoul Rush': 'סיאול ראש',
    'VS BOT': 'נגד בוט',
    'LIVE 1V1': 'חי 1 נגד 1',
    'Take a Shot!': 'לחיים! צ׳ייסר',
    'Introduce Game': 'הכירו את המשחק',
    'Ready to Pour': 'מוכן למזוג',
    'Back to Bar': 'חזרה לבר',
  },
};

export const t = gameTranslator(DICTS);
