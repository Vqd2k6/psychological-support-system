# Hướng dẫn chi tiết: Thiết lập Google Cloud Vertex AI, tải khóa JSON và nạp lên Render

Tài liệu này hướng dẫn trọn vẹn **Bước 1.3** (tạo khóa Vertex AI trên Google Cloud) và **Bước 3** (nạp file khóa `gcp-vertex.json` vào Render) trong quy trình triển khai bản demo tại [infra/render/README.md](README.md).

> **Vì giao diện Google Cloud Console thay đổi liên tục:**
> 1. Tài liệu ưu tiên cung cấp **link URL đi thẳng tới từng trang** (bấm vào là tới đúng màn hình, không phải lần mò menu bên trái).
> 2. Nếu không muốn click qua giao diện Google, hãy dùng **[Cách A: Google Cloud Shell](#cách-a-khuyên-dùng--30-giây-chạy-trọn-gói-bằng-google-cloud-shell)** — chỉ mất 30 giây và không bao giờ bị ảnh hưởng khi Google đổi giao diện.
> 3. Các ảnh đính kèm trong tài liệu là **sơ đồ minh họa bố cục giao diện thực tế** (có đánh số đỏ `① ② ③`), dùng tên dự án mẫu để không làm lộ email/billing thật vào Git.

## Kết quả bạn sẽ có sau khi làm xong

1. **`GOOGLE_CLOUD_PROJECT`**: mã **Project ID** của Google Cloud (ví dụ `workwell-staging-481209`).
2. **Secret File `gcp-vertex.json`** đã nạp vào Render **Env Groups → `workwell-staging`** (Render tự gắn tại `/etc/secrets/gcp-vertex.json`, khớp với `render.yaml`).

---

## Phần 1: Tạo Project, lấy đúng `Project ID` và bật Billing (bắt buộc cho cả Cách A và Cách B)

> **Mẹo tránh lỗi khó chịu nhất:** Nên dùng **tài khoản Gmail cá nhân (`@gmail.com`)** thay vì Gmail công ty/trường học (Google Workspace). Tài khoản Workspace thường bị quản trị viên khóa chính sách tạo khóa JSON (`iam.disableServiceAccountKeyCreation`).

![Sơ đồ chọn Project, lấy Project ID và kiểm tra Billing](images/01-gcp-project-billing.png)

1. Mở [https://console.cloud.google.com/](https://console.cloud.google.com/) và đăng nhập Gmail của bạn.
2. **Bước ①:** Bấm vào ô chọn dự án (**Select a project** / **Chọn một dự án**) ở góc trên bên trái, cạnh chữ *Google Cloud*.
3. **Bước ②:** Nếu chưa có project riêng cho WorkWell, bấm **NEW PROJECT** (**Dự án mới**):
   - **Project name:** đặt ví dụ `WorkWell Staging`.
   - **Location / Organization:** giữ nguyên `No organization` (với Gmail cá nhân).
   - Bấm **CREATE** và chờ khoảng 10–20 giây, sau đó chọn lại project đó ở ô **①**.
4. **Bước ③:** Nhìn kỹ bảng dự án và copy đúng cột **ID** (ví dụ `workwell-staging-481209`), **KHÔNG** copy cột Name (`WorkWell Staging`).
   - Ghi lại chuỗi này — đây chính là giá trị của biến **`GOOGLE_CLOUD_PROJECT`** trên Render.
5. **Bước ④:** Mở link trực tiếp [https://console.cloud.google.com/billing](https://console.cloud.google.com/billing) để đảm bảo project của bạn đã gắn tài khoản thanh toán (**Billing Account**):
   - Vertex AI bắt buộc phải có Billing mới bật được API (tài khoản Google Cloud mới thường được tặng gói Free Trial \$300 dùng trong 90 ngày).
   - Nếu thấy thông báo *"This project has no billing account"*, bấm **Link a billing account** (hoặc **Manage billing accounts** → tạo mới rồi liên kết vào project WorkWell).

---

## Cách A (Khuyên dùng — 30 giây): Chạy trọn gói bằng Google Cloud Shell

Cách này không phải tìm bất kỳ nút hay menu nào trên giao diện Google. Bạn chỉ cần mở cửa sổ dòng lệnh có sẵn ngay trong trình duyệt của Google Cloud.

![Sơ đồ dùng Google Cloud Shell tạo Service Account và tải gcp-vertex.json](images/05-gcp-cloud-shell-fast.png)

1. **Bước ①:** Tại [https://console.cloud.google.com/](https://console.cloud.google.com/), bấm biểu tượng **`>_`** (**Activate Cloud Shell**) ở góc trên bên phải màn hình. Chờ khoảng 10–15 giây để khung terminal màu đen hiện ở nửa dưới màn hình.
2. **Bước ②:** Sửa dòng `PROJECT_ID="..."` thành **Project ID thật** của bạn (lấy ở Phần 1), rồi copy toàn bộ khối lệnh sau dán vào Cloud Shell và bấm **Enter**:

```bash
PROJECT_ID="thay-bang-project-id-cua-ban"
SA_NAME="workwell-vertex"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
gcloud services enable aiplatform.googleapis.com
gcloud iam service-accounts create "$SA_NAME" --display-name="WorkWell Vertex AI" || true
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/aiplatform.user"
gcloud iam service-accounts keys create ~/gcp-vertex.json --iam-account="$SA_EMAIL"
cloudshell download ~/gcp-vertex.json
```

   *(Nếu Cloud Shell hỏi "Authorize Cloud Shell", bấm **Authorize** để cấp phép chạy lệnh `gcloud`.)*

3. **Bước ③:** Hộp thoại tải xuống sẽ hiện ra → bấm **Download** để lưu file `gcp-vertex.json` về máy tính.
   - *Nếu trình duyệt chặn popup:* bấm biểu tượng dấu ba chấm **`⋮`** ở góc trên bên phải khung đen Cloud Shell → chọn **Download** → nhập `gcp-vertex.json` → bấm **Download**.
4. **Dọn bản tạm trên Cloud Shell** (nên làm ngay sau khi tải xong về máy):

```bash
rm -f ~/gcp-vertex.json
```

Xong Cách A! Bạn có thể nhảy thẳng tới **[Phần 2: Kiểm tra file JSON & nạp lên Render](#phần-2-kiểm-tra-file-json-trước-khi-nạp-lên-render)**.

---

## Cách B: Click từng bước trên giao diện Web Google Cloud Console

Nếu bạn muốn tự bấm trên giao diện web (hoặc muốn kiểm tra lại kết quả của Cách A), hãy dùng **các link đi thẳng** bên dưới để tránh lạc trong menu trái của Google.

### Bảng đối chiếu nhanh tên nút Anh – Việt

Nếu tài khoản Google của bạn đang hiển thị tiếng Việt, đối chiếu nhanh tại đây:

| Tiếng Anh | Tiếng Việt trên Google Cloud |
|---|---|
| `Select a project` | Chọn một dự án |
| `Billing` | Thanh toán |
| `APIs & Services` → `Library` | API và Dịch vụ → Thư viện |
| `ENABLE` / `MANAGE` | Bật / Quản lý |
| `IAM & Admin` → `Service Accounts` | IAM và Quản trị → Tài khoản dịch vụ |
| `Create service account` | Tạo tài khoản dịch vụ |
| `Permissions` / `Select a role` | Quyền / Chọn vai trò |
| `Keys` → `Add key` → `Create new key` | Khóa → Thêm khóa → Tạo khóa mới |

---

### Bước B1: Bật Vertex AI API

![Sơ đồ bật Vertex AI API bằng link trực tiếp](images/02-gcp-enable-vertex-api.png)

1. **Bước ①:** Mở thẳng link: [https://console.cloud.google.com/apis/library/aiplatform.googleapis.com](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com)
2. **Bước ②:** Kiểm tra ô chọn Project ở góc trên bên trái đang hiển thị đúng **Project ID** WorkWell của bạn.
3. **Bước ③:** Bấm nút xanh **ENABLE** (**Bật**) và đợi khoảng 15–30 giây.
   - Nếu nút đã hiện chữ **MANAGE** (**Quản lý**) nghĩa là API đã được bật sẵn — chuyển thẳng sang Bước B2.
   - Nếu hiện hộp thoại đòi **Enable Billing**, làm lại Phần 1 bước 5 để gắn Billing Account.

---

### Bước B2: Tạo Service Account và cấp đúng quyền `Vertex AI User`

![Sơ đồ tạo Service Account và gán vai trò Vertex AI User](images/03-gcp-create-service-account.png)

1. **Bước ①:** Mở thẳng link tạo Service Account: [https://console.cloud.google.com/iam-admin/serviceaccounts/create](https://console.cloud.google.com/iam-admin/serviceaccounts/create)
   - *(Hoặc vào danh sách tại [https://console.cloud.google.com/iam-admin/serviceaccounts](https://console.cloud.google.com/iam-admin/serviceaccounts) rồi bấm **`+ CREATE SERVICE ACCOUNT`** ở thanh trên cùng.)*
2. **Bước ② (Mục 1 — Service account details):**
   - **Service account name:** nhập `workwell-vertex` (ô *Service account ID* sẽ tự điền giống vậy).
   - *(Tùy chọn)* **Description:** `Service account cho WorkWell staging goi Vertex AI`.
   - Bấm **CREATE AND CONTINUE** (**Tạo và tiếp tục**).
3. **Bước ③ (Mục 2 — Permissions / Grant this service account access to project):**
   - Bấm vào ô **Select a role** (**Chọn vai trò**).
   - Gõ `Vertex AI User` vào ô tìm kiếm **Filter**.
   - Chọn **đúng một vai trò duy nhất:** **`Vertex AI User`** (`roles/aiplatform.user`).
   - *Không* chọn *Vertex AI Administrator*, *Editor* hay *Owner* để tránh thừa quyền.
   - Bấm **CONTINUE** (**Tiếp tục**).
4. **Bước ④ (Mục 3 — Principals with access):**
   - Bỏ trống toàn bộ mục này, bấm thẳng **DONE** (**Xong**).

---

### Bước B3: Tạo và tải file khóa JSON

> **Chú ý:** Google **không** cho tạo khóa JSON ngay trong lúc tạo tài khoản ở Bước B2. Sau khi bấm **DONE**, bạn sẽ được đưa về danh sách Service Accounts và làm tiếp bước dưới đây.

![Sơ đồ vào tab KEYS tạo và tải file khóa JSON](images/04-gcp-create-json-key.png)

1. **Bước ①:** Tại danh sách [Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts), bấm vào **địa chỉ email** của tài khoản vừa tạo (dạng `workwell-vertex@<project-id>.iam.gserviceaccount.com`).
   - *(Cách tắt: bấm biểu tượng ba chấm **`⋮`** ở cuối dòng bên phải → chọn **Manage keys** / **Quản lý khóa** để vào thẳng Bước ③.)*
2. **Bước ②:** Ở thanh tab ngang phía trên, chuyển từ *DETAILS* sang tab **`KEYS`** (**Khóa**).
3. **Bước ③:** Bấm nút **`ADD KEY`** (**Thêm khóa**) → chọn **`Create new key`** (**Tạo khóa mới**).
4. **Bước ④:** Trong hộp thoại hiện ra, giữ nguyên lựa chọn mặc định **`JSON`** (không chọn P12).
5. **Bước ⑤:** Bấm **`CREATE`** (**Tạo**). Trình duyệt sẽ tự động tải về một file `.json` (dạng `<project-id>-xxxxxxxx.json`) vào thư mục `Downloads` trên máy bạn.

---

## Phần 2: Kiểm tra file JSON trước khi nạp lên Render

Trước khi dán lên Render, mở Terminal trên máy tính của bạn để kiểm tra nhanh file tải về có hợp lệ và đúng Project ID không:

```sh
# Thay đường dẫn bằng đúng tên file vừa tải về trong ~/Downloads
KEY_PATH=~/Downloads/gcp-vertex.json

python3 -c '
import json, sys
data = json.load(open(sys.argv[1]))
assert data.get("type") == "service_account", "Sai loại file (không phải service_account)"
print("✓ JSON hợp lệ")
print("  project_id  :", data["project_id"])
print("  client_email:", data["client_email"])
print("  has_priv_key:", "BEGIN PRIVATE KEY" in data.get("private_key", ""))
' "$KEY_PATH"
```

- Đảm bảo dòng `project_id` in ra **khớp từng ký tự** với biến `GOOGLE_CLOUD_PROJECT` bạn đã nhập trên Render.
- **Bảo mật:** Tuyệt đối **không** copy file `.json` này vào thư mục dự án Git (`psychological-support-system/`) và không gửi file qua chat. Sau khi dán xong vào Render ở Phần 3, bạn nên lưu dự phòng vào password manager (hoặc xóa khỏi `Downloads` vì lúc cần có thể tạo khóa mới trên GCP).

---

## Phần 3 (Bước 3 trên Render): Nạp file khóa vào Render Secret Files

![Sơ đồ thêm Secret File gcp-vertex.json trên Render Dashboard](images/06-render-secret-file.png)

1. Mở [https://dashboard.render.com/env-groups](https://dashboard.render.com/env-groups) (hoặc bấm **Env Groups ①** ở thanh menu bên trái của Render Dashboard).
2. Bấm vào nhóm biến môi trường **`workwell-staging`** (đã được tạo tự động khi áp dụng [render.yaml](../../render.yaml)).
3. Kiểm tra nhanh trong mục **Environment Variables** của `workwell-staging`:
   - `AI_BACKEND` = `vertex`
   - `GOOGLE_CLOUD_PROJECT` = đúng `project_id` vừa kiểm tra ở Phần 2
   - `GOOGLE_CLOUD_LOCATION` = `asia-southeast1`
   - `GOOGLE_APPLICATION_CREDENTIALS` = `/etc/secrets/gcp-vertex.json`
4. Cuộn xuống mục **Secret Files** → bấm **`+ Add file` ②** (nếu Render hiện nút **Edit** trước thì bấm **Edit** trước).
5. **Bước ③ — Ô Filename:** nhập chính xác:
   ```text
   gcp-vertex.json
   ```
   > **⚠ Rất hay gõ nhầm:** Chỉ gõ **`gcp-vertex.json`**, **KHÔNG** gõ `/etc/secrets/gcp-vertex.json` (vì Render tự đặt mọi Secret File vào thư mục `/etc/secrets/`).
6. **Bước ④ — Ô Contents:** bấm biểu tượng **con mắt `👁`** cạnh ô tên file để mở khung nhập nội dung, mở file `.json` trên máy bạn bằng TextEdit / VS Code (hoặc chạy `pbcopy < ~/Downloads/<ten-file>.json` trên Mac để copy sạch không sót dấu `{` `}`), rồi dán toàn bộ vào khung **Contents** → bấm **Done**.
7. **Bước ⑤:** Bấm **Save Changes** ở cuối trang.
8. **Bắt buộc deploy lại để nhận khóa mới:** Vì `render.yaml` tắt auto-deploy (`autoDeployTrigger: "off"`), bạn phải mở từng service theo thứ tự dưới đây và bấm **Manual Deploy → Deploy latest commit**:
   1. `workwell-api`
   2. `workwell-worker`
   *(Nếu bạn vừa sửa cả `PUBLIC_BASE_URL` ở Bước 4 thì Manual Deploy thêm `workwell-web`.)*

---

## Xử lý nhanh các lỗi thường gặp

| Triệu chứng / Lỗi | Nguyên nhân & Cách sửa |
|---|---|
| **Nút `Create new key` bị mờ hoặc báo `iam.disableServiceAccountKeyCreation`** | Do bạn đang dùng tài khoản Google Workspace (trường học/công ty) bật sẵn chính sách chặn tạo khóa JSON. **Cách nhanh nhất cho demo:** dùng tài khoản Gmail cá nhân (`@gmail.com`). Nếu bắt buộc dùng tài khoản tổ chức, Admin vào [Org Policies](https://console.cloud.google.com/iam-admin/orgpolicies/iam-disableServiceAccountKeyCreation) tắt enforcement cho project staging. |
| **Bấm `ENABLE` Vertex AI API báo cần Billing** | Project chưa gắn tài khoản thanh toán. Mở [Billing](https://console.cloud.google.com/billing) để liên kết thẻ/tài khoản Free Trial \$300 vào project. |
| **Log `workwell-api` báo `PERMISSION_DENIED` khi chat AI** | 1) Chưa bật Vertex AI API (`aiplatform.googleapis.com`) trên đúng project, HOẶC 2) Service Account thiếu vai trò `Vertex AI User` (`roles/aiplatform.user`), HOẶC 3) `GOOGLE_CLOUD_PROJECT` đang điền nhầm **Project Name** thay vì **Project ID**. |
| **Log `workwell-api` báo không tìm thấy file `/etc/secrets/gcp-vertex.json`** | 1) Đặt sai Filename trên Render (vd gõ thừa `/etc/secrets/` hoặc sai chính tả), HOẶC 2) Quên bấm **Manual Deploy** cho `workwell-api` và `workwell-worker` sau khi lưu Secret File. |
| **Log `workwell-api` báo `PermissionError` khi đọc `/etc/secrets/gcp-vertex.json`** | Container `backend/Dockerfile` chạy bằng non-root user (`uid 10001`). Nếu gặp lỗi này trên Render thật, báo lại dev để đổi cách nạp khóa JSON qua biến môi trường thay vì file mount. |
| **Log `workwell-api` báo model không tồn tại ở vùng `asia-southeast1`** | Mặc định `backend/app/core/config.py` đặt `LLM_CHAT_MODEL=gemini-3.8-flash`, `LLM_SOS_MODEL=gemini-3.8-flash`, `LLM_SUMMARY_MODEL=gemini-3.5-flash-lite`. Vào Env Group `workwell-staging`, thêm 3 biến này (hoặc đổi `GOOGLE_CLOUD_LOCATION` sang vùng khác như `us-central1`, nhưng **không** được đặt là `global`) rồi Manual Deploy lại `workwell-api` và `workwell-worker`. |
