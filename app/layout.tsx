// 2026-12-07 01:21 KST
import type { Metadata } from "next";
import "./globals.css";
import { Header } from "./Header";

export const metadata: Metadata = {
  title: "공정한 퀴즈 대회",
  description: "출제자가 퀴즈 대회를 열고 응시자가 제한 시간 안에 문항을 푸는 앱",
};

// 공고 2.6.9항: 커밋 번호 앞 7자리와 제출자를 모든 화면 아래에 보인다(DESIGN 6.1).
const buildSha = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local";
const submitter = "1924 김보빈";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <Header />
        <div className="page">{children}</div>
        <footer className="footer">
          <span data-testid="build-sha">{buildSha}</span>{" "}
          <span data-testid="submitter">{submitter}</span>
        </footer>
      </body>
    </html>
  );
}
