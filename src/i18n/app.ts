// App-level i18n. A single module-level locale (shared by every component that
// calls `useAppLocale()` so all views stay in sync) drives the visible UI
// strings via `t(key)` and also drives Vditor's language (see VEditor.vue).
//
// Supported languages mirror Vditor's subset (src/i18n/vditor.ts): German,
// English, Spanish, French, Japanese, Korean, Portuguese (Brazil), Russian,
// Simplified Chinese. The locale is persisted to localStorage and seeded from
// the browser language; switching it updates the whole app on the fly.

import { ref } from 'vue'
import type { Ref } from 'vue'
import { resolveVitorLang } from './vditor'
import type { VitorLangId } from './vditor'

export type AppLocale = VitorLangId

const STORAGE_KEY = 'scopechat_locale'

// UI message keys. Tokens that are technical identifiers (endpoints, code-mode
// field names, the app brand) are intentionally kept identical in every locale.
export type AppKey =
  | 'brand'
  | 'darkMode'
  | 'newSession'
  | 'clearSession'
  | 'forkSession'
  | 'forkSelection'
  | 'removeFromContext'
  | 'restoreFromContext'
  | 'exportAll'
  | 'importSession'
  | 'settings'
  | 'closeSettings'
  | 'endpoint'
  | 'apiKey'
  | 'clearApiKey'
  | 'model'
  | 'clearModel'
  | 'refreshModels'
  | 'loadingModels'
  | 'pickModel'
  | 'noModels'
  | 'modelListError'
  | 'openaiMode'
  | 'returnProgress'
  | 'ssePingInterval'
  | 'tools'
  | 'getDatetime'
  | 'getInfo'
  | 'resetSettings'
  | 'prevSession'
  | 'prevSessionBack'
  | 'nextSession'
  | 'nextSessionForward'
  | 'send'
  | 'composerPlaceholder'
  | 'thinking'
  | 'editPlaceholder'
  | 'copy'
  | 'copyThinking'
  | 'modify'
  | 'save'
  | 'cancel'
  | 'copied'
  | 'noMessagesYet'
  | 'showThinking'
  | 'hideThinking'
  | 'noThinking'
  | 'thinkingLevel'
  | 'thinkingOff'
  | 'thinkingLow'
  | 'thinkingMedium'
  | 'thinkingHigh'
  | 'language'
  | 'languageLabel'

// Display names shown in the switcher, in each language's own script.
export const LOCALE_NAMES: Record<AppLocale, string> = {
  de_DE: 'Deutsch',
  en_US: 'English',
  es_ES: 'Español',
  fr_FR: 'Français',
  ja_JP: '日本語',
  ko_KR: '한국어',
  pt_BR: 'Português',
  ru_RU: 'Русский',
  zh_CN: '中文',
}

// `M[locale][key]`. `en_US` is the fallback, so an unset key still renders
// sensibly. Technical tokens below are identical across locales on purpose.
const M = {
  en_US: {
    brand: 'ScopedChat2',
    darkMode: 'Toggle dark mode',
    newSession: 'New',
    clearSession: 'Clear',
    forkSession: 'Fork',
    forkSelection: 'Fork selection',
    removeFromContext: 'Remove from context',
    restoreFromContext: 'Restore from context',
    exportAll: 'Export',
    importSession: 'Import',
    settings: 'Settings',
    closeSettings: 'Close settings',
    endpoint: 'llama.cpp endpoint (http://host:8080/v1)',
    apiKey: 'API key',
    clearApiKey: 'Clear stored API key',
    model: 'model (required)',
    clearModel: 'Clear stored model',
    refreshModels: 'Reload model list',
    loadingModels: 'Loading models…',
    pickModel: 'Pick a model…',
    noModels: 'No models found',
    modelListError: 'Could not load models',
    openaiMode: 'OpenAI mode',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'tools',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Reset settings',
    prevSession: 'Previous session',
    prevSessionBack: 'Previous session (back)',
    nextSession: 'Next session',
    nextSessionForward: 'Next session (forward)',
    send: 'Send',
    composerPlaceholder: 'Message… (Ctrl/Cmd+Enter to send)',
    thinking: 'Thinking…',
    editPlaceholder: 'Type to edit…',
    copy: 'Copy',
    copyThinking: 'Copy thinking',
    modify: 'Modify',
    save: 'Save',
    cancel: 'Cancel',
    copied: 'Copied',
    noMessagesYet: 'No messages yet.',
    showThinking: 'Show thinking…',
    hideThinking: 'Hide thinking…',
    thinkingLevel: 'Thinking',
    noThinking: 'No thinking tokens.',
    thinkingOff: 'Off',
    thinkingLow: 'Low',
    thinkingMedium: 'Medium',
    thinkingHigh: 'High',
    language: 'Language',
    languageLabel: 'Select a language',
  },
  de_DE: {
    brand: 'ScopedChat2',
    darkMode: 'Dark-Modell umschalten',
    newSession: 'Neu',
    clearSession: 'Löschen',
    forkSession: 'Zweigen',
    forkSelection: 'Zweigen (Auswahl)',
    removeFromContext: 'Aus Kontext entfernen',
    restoreFromContext: 'Aus Kontext wiederherstellen',
    exportAll: 'Exportieren',
    importSession: 'Importieren',
    settings: 'Einstellungen',
    closeSettings: 'Einstellungen schließen',
    endpoint: 'llama.cpp Endpoint (http://host:8080/v1)',
    apiKey: 'API-Schlüssel',
    clearApiKey: 'Gespeicherten API-Schlüssel löschen',
    model: 'Modell (erforderlich)',
    clearModel: 'Gespeichertes Modell löschen',
    refreshModels: 'Modellliste neu laden',
    loadingModels: 'Modelle werden geladen…',
    pickModel: 'Modell wählen…',
    noModels: 'Keine Modelle gefunden',
    modelListError: 'Modelle konnten nicht geladen werden',
    openaiMode: 'OpenAI-Modus',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'Werkzeuge',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Einstellungen zurücksetzen',
    prevSession: 'Vorherige Sitzung',
    prevSessionBack: 'Vorherige Sitzung (zurück)',
    nextSession: 'Nächste Sitzung',
    nextSessionForward: 'Nächste Sitzung (vor)',
    send: 'Senden',
    composerPlaceholder: 'Nachricht… (Strg/Cmd+Enter zum Senden)',
    thinking: 'Denkt…',
    editPlaceholder: 'Zum Bearbeiten eingeben…',
    copy: 'Kopieren',
    modify: 'Ändern',
    save: 'Speichern',
    cancel: 'Abbrechen',
    copyThinking: 'Denken kopieren',
    copied: 'Kopiert',
    noMessagesYet: 'Noch keine Nachrichten.',
    showThinking: 'Denken anzeigen…',
    hideThinking: 'Denken verbergen…',
    thinkingLevel: 'Denken',
    noThinking: 'Keine Denk-Tokens.',
    thinkingOff: 'Aus',
    thinkingLow: 'Niedrig',
    thinkingMedium: 'Mittel',
    thinkingHigh: 'Hoch',
    language: 'Sprache',
    languageLabel: 'Sprache auswählen',
  },
  es_ES: {
    brand: 'ScopedChat2',
    darkMode: 'Alternar modo oscuro',
    newSession: 'Nueva',
    clearSession: 'Limpiar',
    forkSession: 'Ramar',
    forkSelection: 'Ramar selección',
    removeFromContext: 'Quitar del contexto',
    restoreFromContext: 'Restaurar del contexto',
    exportAll: 'Exportar',
    importSession: 'Importar',
    settings: 'Ajustes',
    closeSettings: 'Cerrar ajustes',
    endpoint: 'endpoint de llama.cpp (http://host:8080/v1)',
    apiKey: 'Clave API',
    clearApiKey: 'Eliminar clave API guardada',
    model: 'modelo (requerido)',
    clearModel: 'Eliminar modelo guardado',
    refreshModels: 'Recargar lista de modelos',
    loadingModels: 'Cargando modelos…',
    pickModel: 'Elegir un modelo…',
    noModels: 'No se encontraron modelos',
    modelListError: 'No se pudieron cargar los modelos',
    openaiMode: 'Modo OpenAI',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'herramientas',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Restablecer ajustes',
    prevSession: 'Sesión anterior',
    prevSessionBack: 'Sesión anterior (atrás)',
    nextSession: 'Sesión siguiente',
    nextSessionForward: 'Sesión siguiente (adelante)',
    send: 'Enviar',
    composerPlaceholder: 'Mensaje… (Ctrl/Cmd+Enter para enviar)',
    thinking: 'Pensando…',
    editPlaceholder: 'Escribe para editar…',
    copy: 'Copiar',
    modify: 'Modificar',
    save: 'Guardar',
    cancel: 'Cancelar',
    copyThinking: 'Copiar pensamiento',
    copied: 'Copiado',
    noMessagesYet: 'Aún no hay mensajes.',
    showThinking: 'Mostrar pensamiento…',
    hideThinking: 'Ocultar pensamiento…',
    thinkingLevel: 'Pensamiento',
    noThinking: 'No hay tokens de pensamiento.',
    thinkingOff: 'Desactivado',
    thinkingLow: 'Bajo',
    thinkingMedium: 'Medio',
    thinkingHigh: 'Alto',
    language: 'Idioma',
    languageLabel: 'Seleccionar idioma',
  },
  fr_FR: {
    brand: 'ScopedChat2',
    darkMode: 'Basculer le mode sombre',
    newSession: 'Nouveau',
    clearSession: 'Effacer',
    forkSession: 'Séparer',
    forkSelection: 'Séparer la sélection',
    removeFromContext: 'Du contexte',
    restoreFromContext: 'Restaurer du contexte',
    exportAll: 'Exporter',
    importSession: 'Importer',
    settings: 'Paramètres',
    closeSettings: 'Fermer les paramètres',
    endpoint: 'endpoint de llama.cpp (http://host:8080/v1)',
    apiKey: 'Clé API',
    clearApiKey: 'Effacer la clé API stockée',
    model: 'modèle (requis)',
    clearModel: 'Effacer le modèle stocké',
    refreshModels: 'Recharger la liste des modèles',
    loadingModels: 'Chargement des modèles…',
    pickModel: 'Choisir un modèle…',
    noModels: 'Aucun modèle trouvé',
    modelListError: 'Impossible de charger les modèles',
    openaiMode: 'Mode OpenAI',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'outils',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Réinitialiser les paramètres',
    prevSession: 'Session précédente',
    prevSessionBack: 'Session précédente (retour)',
    nextSession: 'Session suivante',
    nextSessionForward: 'Session suivante (suivant)',
    send: 'Envoyer',
    composerPlaceholder: 'Message… (Ctrl/Cmd+Entrée pour envoyer)',
    thinking: 'En écriture…',
    editPlaceholder: 'Écrire pour modifier…',
    copy: 'Copier',
    modify: 'Modifier',
    save: 'Enregistrer',
    cancel: 'Annuler',
    copyThinking: 'Copier la réflexion',
    copied: 'Copié',
    noMessagesYet: 'Aucun message pour le moment.',
    showThinking: 'Afficher la réflexion…',
    hideThinking: 'Masquer la réflexion…',
    thinkingLevel: 'Réflexion',
    noThinking: 'Aucun jeton de réflexion.',
    thinkingOff: 'Désactivé',
    thinkingLow: 'Faible',
    thinkingMedium: 'Moyen',
    thinkingHigh: 'Élevé',
    language: 'Langue',
    languageLabel: 'Sélectionner la langue',
  },
  ja_JP: {
    brand: 'ScopedChat2',
    darkMode: 'ダークモード切替',
    newSession: '新規',
    clearSession: 'クリア',
    forkSession: '分岐',
    forkSelection: '分岐選択',
    removeFromContext: 'コンテキストから削除',
    restoreFromContext: 'コンテキストから復元',
    exportAll: 'エクスポート',
    importSession: 'インポート',
    settings: '設定',
    closeSettings: '設定を閉じる',
    endpoint: 'llama.cpp エンドポイント (http://host:8080/v1)',
    apiKey: 'API キー',
    clearApiKey: '保存した API キーを削除',
    model: 'モデル（必須）',
    clearModel: '保存したモデルを削除',
    refreshModels: 'モデル一覧を再読み込み',
    loadingModels: 'モデルを読み込み中…',
    pickModel: 'モデルを選択…',
    noModels: 'モデルが見つかりません',
    modelListError: 'モデルを読み込めませんでした',
    openaiMode: 'OpenAI モード',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'ツール',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: '設定を初期化',
    prevSession: '前のセッション',
    prevSessionBack: '前のセッション（戻る）',
    nextSession: '次のセッション',
    nextSessionForward: '次のセッション（進む）',
    send: '送信',
    composerPlaceholder: 'メッセージ… (Ctrl/Cmd+Enter で送信)',
    thinking: '思考中…',
    editPlaceholder: '入力して編集…',
    copy: 'コピー',
    modify: '修正',
    save: '保存',
    cancel: 'キャンセル',
    copyThinking: '思考をコピー',
    copied: 'コピーしました',
    noMessagesYet: 'メッセージがありません。',
    showThinking: '思考を表示…',
    hideThinking: '思考を隠す…',
    thinkingLevel: '思考',
    noThinking: '思考トークンがありません。',
    thinkingOff: 'OFF',
    thinkingLow: '低',
    thinkingMedium: '中',
    thinkingHigh: '高',
    language: '言語',
    languageLabel: '言語を選択',
  },
  ko_KR: {
    brand: 'ScopedChat2',
    darkMode: '다크 모드 전환',
    newSession: '신규',
    clearSession: '삭제',
    forkSession: '나누기',
    forkSelection: '나누기 선택',
    removeFromContext: '컨텍스트에서 삭제',
    restoreFromContext: '컨텍스트에서 복원',
    exportAll: '내보내기',
    importSession: '가져오기',
    settings: '설정',
    closeSettings: '설정 닫기',
    endpoint: 'llama.cpp 엔드포인트 (http://host:8080/v1)',
    apiKey: 'API 키',
    clearApiKey: '저장된 API 키 삭제',
    model: '모델 (필수)',
    clearModel: '저장된 모델 삭제',
    refreshModels: '모델 목록 다시 불러오기',
    loadingModels: '모델 불러오는 중…',
    pickModel: '모델 선택…',
    noModels: '모델을 찾을 수 없습니다',
    modelListError: '모델을 불러올 수 없습니다',
    openaiMode: 'OpenAI 모드',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: '툴',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: '설정 초기화',
    prevSession: '이전 세션',
    prevSessionBack: '이전 세션 (뒤)',
    nextSession: '다음 세션',
    nextSessionForward: '다음 세션 (앞)',
    send: '보내기',
    composerPlaceholder: '메시지… (Ctrl/Cmd+Enter로 전송)',
    thinking: '생각 중…',
    editPlaceholder: '입력하여 편집…',
    copy: '복사',
    modify: '수정',
    save: '저장',
    cancel: '취소',
    copyThinking: '사고 복사',
    copied: '복사됨',
    noMessagesYet: '메시지 없습니다.',
    showThinking: '사고 표시…',
    hideThinking: '사고 숨김…',
    thinkingLevel: '사고',
    noThinking: '사고 토큰이 없습니다.',
    thinkingOff: '꺼짐',
    thinkingLow: '낮음',
    thinkingMedium: '중간',
    thinkingHigh: '높음',
    language: '언어',
    languageLabel: '언어 선택',
  },
  pt_BR: {
    brand: 'ScopedChat2',
    darkMode: 'Alternar modo escuro',
    newSession: 'Nova',
    clearSession: 'Limpar',
    forkSession: 'Ramar',
    forkSelection: 'Ramar seleção',
    removeFromContext: 'Remover do contexto',
    restoreFromContext: 'Restaurar do contexto',
    exportAll: 'Exportar',
    importSession: 'Importar',
    settings: 'Configurações',
    closeSettings: 'Fechar configurações',
    endpoint: 'endpoint do llama.cpp (http://host:8080/v1)',
    apiKey: 'Chave API',
    clearApiKey: 'Apagar chave API salva',
    model: 'modelo (obrigatório)',
    clearModel: 'Apagar modelo salvo',
    refreshModels: 'Recarregar lista de modelos',
    loadingModels: 'Carregando modelos…',
    pickModel: 'Escolher um modelo…',
    noModels: 'Nenhum modelo encontrado',
    modelListError: 'Não foi possível carregar os modelos',
    openaiMode: 'Modo OpenAI',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'ferramentas',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Redefinir configurações',
    prevSession: 'Sessão anterior',
    prevSessionBack: 'Sessão anterior (voltar)',
    nextSession: 'Sessão seguinte',
    nextSessionForward: 'Sessão seguinte (avançar)',
    send: 'Enviar',
    composerPlaceholder: 'Mensagem… (Ctrl/Cmd+Enter para enviar)',
    thinking: 'Pensando…',
    editPlaceholder: 'Digite para editar…',
    copy: 'Copiar',
    modify: 'Modificar',
    save: 'Salvar',
    cancel: 'Cancelar',
    copyThinking: 'Copiar pensamento',
    copied: 'Copiado',
    noMessagesYet: 'Nenhuma mensagem ainda.',
    showThinking: 'Mostrar pensamento…',
    hideThinking: 'Ocultar pensamento…',
    thinkingLevel: 'Pensamento',
    noThinking: 'Nenhuma token de pensamento.',
    thinkingOff: 'Desativado',
    thinkingLow: 'Baixo',
    thinkingMedium: 'Médio',
    thinkingHigh: 'Alto',
    language: 'Idioma',
    languageLabel: 'Selecionar idioma',
  },
  ru_RU: {
    brand: 'ScopedChat2',
    darkMode: 'Переключить тёмную тему',
    newSession: 'Новая',
    clearSession: 'Очистить',
    forkSession: 'Отделить',
    forkSelection: 'Выбор отделения',
    removeFromContext: 'Из контекста',
    restoreFromContext: 'Восстановить из контекста',
    exportAll: 'Экспорт',
    importSession: 'Импорт',
    settings: 'Настройки',
    closeSettings: 'Закрыть настройки',
    endpoint: 'эндпоинт llama.cpp (http://host:8080/v1)',
    apiKey: 'API ключ',
    clearApiKey: 'Удалить сохранённый API-ключ',
    model: 'модель (обязательно)',
    clearModel: 'Удалить сохранённую модель',
    refreshModels: 'Перезагрузить список моделей',
    loadingModels: 'Загрузка моделей…',
    pickModel: 'Выбрать модель…',
    noModels: 'Модели не найдены',
    modelListError: 'Не удалось загрузить модели',
    openaiMode: 'Режим OpenAI',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: 'инструменты',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: 'Сбросить настройки',
    prevSession: 'Предыдущая сессия',
    prevSessionBack: 'Предыдущая сессия (назад)',
    nextSession: 'Следующая сессия',
    nextSessionForward: 'Следующая сессия (вперед)',
    send: 'Отправить',
    composerPlaceholder: 'Сообщение… (Ctrl/Cmd+Enter для отправки)',
    thinking: 'Думает…',
    editPlaceholder: 'Введите для редактирования…',
    copy: 'Копировать',
    modify: 'Изменить',
    save: 'Сохранить',
    cancel: 'Отмена',
    copyThinking: 'Копировать рассуждение',
    copied: 'Скопировано',
    noMessagesYet: 'Сообщения пока нет.',
    showThinking: 'Показать рассуждение…',
    hideThinking: 'Скрыть рассуждение…',
    thinkingLevel: 'Рассуждение',
    noThinking: 'Токенов рассуждения нет.',
    thinkingOff: 'Выключено',
    thinkingLow: 'Низкий',
    thinkingMedium: 'Средний',
    thinkingHigh: 'Высокий',
    language: 'Язык',
    languageLabel: 'Выбрать язык',
  },
  zh_CN: {
    brand: 'ScopedChat2',
    darkMode: '切换深色模式',
    newSession: '新建',
    clearSession: '清除',
    forkSession: '分叉',
    forkSelection: '分叉选择',
    removeFromContext: '从上下文中移除',
    restoreFromContext: '从上下文恢复',
    exportAll: '导出',
    importSession: '导入',
    settings: '设置',
    closeSettings: '关闭设置',
    endpoint: 'llama.cpp 端点 (http://host:8080/v1)',
    apiKey: 'API 密钥',
    clearApiKey: '清除已存储的 API 密钥',
    model: '模型（必填）',
    clearModel: '清除已存储的模型',
    refreshModels: '重新加载模型列表',
    loadingModels: '正在加载模型…',
    pickModel: '选择模型…',
    noModels: '未找到模型',
    modelListError: '无法加载模型',
    openaiMode: 'OpenAI 模式',
    returnProgress: 'return_progress',
    ssePingInterval: 'sse_ping_interval',
    tools: '工具',
    getDatetime: 'get_datetime',
    getInfo: 'get_info',
    resetSettings: '重置设置',
    prevSession: '上一个会话',
    prevSessionBack: '上一个会话（返回）',
    nextSession: '下一个会话',
    nextSessionForward: '下一个会话（前进）',
    send: '发送',
    composerPlaceholder: '消息… (Ctrl/Cmd+Enter 发送)',
    thinking: '思考中…',
    editPlaceholder: '输入以编辑…',
    copy: '复制',
    modify: '修改',
    save: '保存',
    cancel: '取消',
    copyThinking: '复制思考',
    copied: '已复制',
    noMessagesYet: '暂无消息。',
    showThinking: '展示思考…',
    hideThinking: '隐藏思考…',
    thinkingLevel: '思考',
    noThinking: '没有思考令牌。',
    thinkingOff: '关闭',
    thinkingLow: '低',
    thinkingMedium: '中',
    thinkingHigh: '高',
    language: '语言',
    languageLabel: '选择语言',
  },
} as const

export type Messages = typeof M.en_US

// Shared singleton locale. Every `useAppLocale()` call reads this ref, so the
// switcher and all views stay in sync without prop drilling.
function seed(): AppLocale {
  const fromNav = resolveVitorLang(
    typeof navigator !== 'undefined' ? navigator.language : ''
  )
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) return resolveVitorLang(stored)
  } catch {}
  return fromNav
}

export const appLocale = ref<AppLocale>(seed())

export function useAppLocale(): {
  locale: Ref<AppLocale>
  setLocale: (l: AppLocale) => void
  t: (key: AppKey) => string
} {
  function setLocale(l: AppLocale) {
    appLocale.value = l
    try {
      localStorage.setItem(STORAGE_KEY, l)
    } catch {}
  }
  function t(key: AppKey): string {
    const table = M[appLocale.value]
    return table ? (table[key] ?? M.en_US[key]) ?? key : M.en_US[key] ?? key
  }
  return { locale: appLocale, setLocale, t }
}
