# HistorySphere AI

Ứng dụng khám phá lịch sử thế giới tương tác trên quả địa cầu 3D, hỗ trợ 7 ngôn ngữ (`vi`, `en`, `fr`, `de`, `es`, `zh`, `ja`), hiển thị các điểm đánh dấu sự kiện 3D theo phân loại (**Nhân vật**, **Kiến trúc**, **Hiện vật**), tái dựng hình ảnh lịch sử và trợ lý trò chuyện AI.

## Tính năng chính

- **Quả địa cầu 3D tương tác**: Xoay, phóng to/thu nhỏ, chọn quốc gia trực tiếp hoặc tìm kiếm địa danh.
- **Điểm đánh dấu sự kiện 3D**:
  - **Nhân vật** (tượng/bệ bán thân tông vàng hổ phách)
  - **Kiến trúc** (đền đài/tượng đài nhiều tầng tông xanh ngọc)
  - **Hiện vật** (tinh thể cổ vật có vòng quỹ đạo tông xanh lam)
  - Di chuột vào từng điểm đánh dấu để xem chú thích (tiêu đề, loại, mô tả ngắn).
- **Mục lục & Lịch sử tìm kiếm**: Đổi ngôn ngữ giao diện và xem/chọn lại các mốc thời gian đã tra cứu ngay trong ngăn **Mục lục**.
- **Bảo mật khóa API**: Toàn bộ lời gọi Gemini AI đều đi qua máy chủ trung gian Express (`/api/*`); trình duyệt không nhận khóa `GEMINI_API_KEY`.

## Yêu cầu môi trường

- **Node.js** >= 20 (khuyến nghị Node 22+)
- **npm** (đi kèm Node.js)
- Một khóa API từ **Google AI Studio** (`GEMINI_API_KEY`)

## Hướng dẫn chạy cục bộ trên VS Code / Antigravity

### 1. Clone dự án từ GitHub

```bash
git clone <URL_REPO_GITHUB_CUA_BAN>
cd <TEN_THU_MUC_DU_AN>
```

Mở thư mục bằng **VS Code** hoặc **Antigravity**:

```bash
code .
```

### 2. Cài đặt thư viện

```bash
npm install
```

### 3. Cấu hình biến môi trường

Sao chép file `.env.example` thành `.env`:

- **macOS / Linux**:
  ```bash
  cp .env.example .env
  ```
- **Windows (PowerShell)**:
  ```powershell
  Copy-Item .env.example .env
  ```

Mở file `.env` và điền khóa API của bạn:

```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
APP_URL=http://localhost:3000
```

> **Lưu ý bảo mật**: Không bao giờ commit file `.env` lên GitHub. File `.gitignore` của dự án đã tự động loại trừ mọi file `.env*` (ngoại trừ `.env.example`).

### 4. Chạy ở chế độ phát triển (Development)

```bash
npm run dev
```

Sau đó mở trình duyệt tại: `http://localhost:3000`

### 5. Kiểm tra lỗi & Build bản phát hành (Production)

```bash
npm run lint
npm run build
```

Để chạy bản đã build:

- **macOS / Linux**:
  ```bash
  NODE_ENV=production npm start
  ```
- **Windows (PowerShell)**:
  ```powershell
  $env:NODE_ENV="production"; npm start
  ```

## Cấu trúc thư mục chính

- `server.ts` — Máy chủ Express làm proxy bảo mật cho các route `/api/*` và phục vụ giao diện Vite / bản build.
- `src/App.tsx` — Khung ứng dụng chính, thanh tìm kiếm, bảng thông tin lịch sử và ngăn Mục lục.
- `src/components/Globe.tsx` — Quả địa cầu 3D, đường biên giới quốc gia và các mô hình marker sự kiện 3D kèm tooltip.
- `src/components/ChatAssistant.tsx` — Cửa sổ trợ lý trò chuyện lịch sử AI.
- `src/services/historyService.ts` — Lớp gọi API phía trình duyệt kết nối tới `/api/*`.
- `src/utils/countryNames.ts` — Bộ từ điển dịch giao diện và tên quốc gia cho 7 ngôn ngữ.
