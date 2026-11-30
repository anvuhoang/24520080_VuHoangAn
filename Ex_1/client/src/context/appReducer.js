// client/src/context/appReducer.js

export const ACTION_TYPES = Object.freeze({
  TOGGLE_THEME: 'TOGGLE_THEME',
  SET_TAB: 'SET_TAB',
  SET_FILTER: 'SET_FILTER',
  SET_PAGE: 'SET_PAGE',
  SET_EVIDENCE: 'SET_EVIDENCE',
  ENDORSE_REEL: 'ENDORSE_REEL',
  SET_ROOM: 'SET_ROOM',
  APPEND_MESSAGE: 'APPEND_MESSAGE',
  SET_MESSAGES: 'SET_MESSAGES',
  SET_USER: 'SET_USER'
});

export const INITIAL_CLIPS = Object.freeze([
  Object.freeze({
    _id: 'clip-himass-01',
    title: 'Himass Erangel 60fps Handcam — PGS Match 4',
    playerTag: 'Himass',
    stage: 'PGS Finals',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    fps: 60.0,
    verticalRecoilDeg: 14.2,
    syncOffsetMs: 0,
    endorsements: 128
  }),
  Object.freeze({
    _id: 'clip-tanvuu-01',
    title: 'TanVuu Miramar Spray Telemetry — PGS Match 6',
    playerTag: 'TanVuu',
    stage: 'PGS Finals',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    fps: 59.8,
    verticalRecoilDeg: 13.8,
    syncOffsetMs: 4,
    endorsements: 114
  }),
  Object.freeze({
    _id: 'clip-himass-02',
    title: 'Himass Taego Beryl Micro-Adjustment Frame Audit',
    playerTag: 'Himass',
    stage: 'Group Stage',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    fps: 60.0,
    verticalRecoilDeg: 15.1,
    syncOffsetMs: 2,
    endorsements: 95
  }),
  Object.freeze({
    _id: 'clip-tanvuu-02',
    title: 'TanVuu Sanhok Close-Quarter Mouse Cam Sync',
    playerTag: 'TanVuu',
    stage: 'Group Stage',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
    fps: 58.6,
    verticalRecoilDeg: 12.9,
    syncOffsetMs: 8,
    endorsements: 82
  }),
  Object.freeze({
    _id: 'clip-himass-03',
    title: 'Himass Rondo AUG Vertical Recoil Trace',
    playerTag: 'Himass',
    stage: 'Qualifiers',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    fps: 60.0,
    verticalRecoilDeg: 14.5,
    syncOffsetMs: 1,
    endorsements: 76
  }),
  Object.freeze({
    _id: 'clip-tanvuu-03',
    title: 'TanVuu Vikendi DMR Frame-by-Frame Input Log',
    playerTag: 'TanVuu',
    stage: 'Qualifiers',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    fps: 59.4,
    verticalRecoilDeg: 11.7,
    syncOffsetMs: 3,
    endorsements: 69
  }),
  Object.freeze({
    _id: 'clip-himass-04',
    title: 'Himass Sept 23 Ban Timeline Comparison Clip',
    playerTag: 'Himass',
    stage: 'Appeal Review',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    fps: 60.0,
    verticalRecoilDeg: 14.0,
    syncOffsetMs: 0,
    endorsements: 142
  }),
  Object.freeze({
    _id: 'clip-tanvuu-04',
    title: 'TanVuu Sept 23 Server Tickrate vs POV Sync',
    playerTag: 'TanVuu',
    stage: 'Appeal Review',
    videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    fps: 59.9,
    verticalRecoilDeg: 13.4,
    syncOffsetMs: 2,
    endorsements: 131
  })
]);

export const INITIAL_STATE = Object.freeze({
  theme: 'dark',
  activeTab: 'evidence',
  activeRoom: 'appeal-hub',
  evidenceList: INITIAL_CLIPS,
  filterTag: '',
  currentPage: 1,
  pageSize: 4,
  messages: [],
  user: null
});

export function appReducer(state = INITIAL_STATE, action) {
  if (!action || typeof action.type !== 'string') return state;

  switch (action.type) {
    case ACTION_TYPES.TOGGLE_THEME:
      return {
        ...state,
        theme: state.theme === 'dark' ? 'light' : 'dark'
      };

    case ACTION_TYPES.SET_TAB:
      return {
        ...state,
        activeTab: action.payload || 'evidence'
      };

    case ACTION_TYPES.SET_FILTER:
      return {
        ...state,
        filterTag: typeof action.payload === 'string' ? action.payload : '',
        currentPage: 1
      };

    case ACTION_TYPES.SET_PAGE: {
      const nextPage = Number(action.payload);
      if (!Number.isInteger(nextPage) || nextPage < 1) return state;
      return {
        ...state,
        currentPage: nextPage
      };
    }

    case ACTION_TYPES.SET_EVIDENCE:
      return Array.isArray(action.payload)
        ? { ...state, evidenceList: action.payload }
        : state;

    case ACTION_TYPES.ENDORSE_REEL: {
      const targetId = action.payload?.id ?? action.payload;
      if (!targetId) return state;
      const nextCount = action.payload?.endorsements;
      return {
        ...state,
        evidenceList: state.evidenceList.map((clip) =>
          clip._id === targetId
            ? {
                ...clip,
                endorsements:
                  typeof nextCount === 'number' ? nextCount : clip.endorsements + 1
              }
            : clip
        )
      };
    }

    case ACTION_TYPES.SET_ROOM:
      return {
        ...state,
        activeRoom: action.payload || 'appeal-hub',
        messages: []
      };

    case ACTION_TYPES.APPEND_MESSAGE: {
      const msg = action.payload;
      if (!msg || !msg._id) return state;
      if (state.messages.some((m) => m._id === msg._id)) return state;
      return {
        ...state,
        messages: [...state.messages, msg]
      };
    }

    case ACTION_TYPES.SET_MESSAGES:
      return Array.isArray(action.payload)
        ? { ...state, messages: action.payload }
        : state;

    case ACTION_TYPES.SET_USER:
      return {
        ...state,
        user: action.payload ?? null
      };

    default:
      return state;
  }
}
