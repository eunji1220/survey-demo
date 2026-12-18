# 정리수납 교육 만족도 조사

가족센터 교육이 끝난 뒤, 이용자가 휴대폰으로 만족도 조사에 답하고
담당자가 통계와 결과보고서를 보는 웹앱입니다.

## 주소
- 이용자 설문: `/?c=회차번호`
- 담당자 관리: `/admin`

## 올릴 때 (설치 없이 크롬만)
1. 이 폴더 "안의 것"을 GitHub에 올립니다.
2. Vercel에서 그 GitHub 저장소를 불러옵니다.
3. Vercel 환경변수 6개를 넣습니다.
   - VITE_FIREBASE_API_KEY
   - VITE_FIREBASE_AUTH_DOMAIN
   - VITE_FIREBASE_PROJECT_ID
   - VITE_FIREBASE_STORAGE_BUCKET
   - VITE_FIREBASE_MESSAGING_SENDER_ID
   - VITE_FIREBASE_APP_ID

## 문항 바꾸기
`src/questions.js` 한 파일만 고치면 설문·통계·보고서가 함께 바뀝니다.
