# Tạo từ Trang cá nhân: check-in và bộ sưu tập

Chủ dự án chốt ngày 1/12/2026, sau bản vẽ cùng ngày. Tài liệu này là kế
hoạch; PR nào làm một bước thì đánh dấu bước đó ở đây trong cùng PR.

## 1. Vì sao

Trang cá nhân là nơi check-in và bộ sưu tập của mình hiện ra, nhưng không
có lối tạo ở đó. Check-in hôm nay chỉ bắt đầu được từ trang một quán
(`placeDetail/CheckinPill`), tức là phải tìm ra quán trước. Bộ sưu tập tạo
được từ tab Bộ sưu tập, và từ Trang cá nhân chỉ khi trang còn trống.

## 2. Quyết định đã chốt

1. **Một hàng dưới bốn con số:** tiêu đề "Hoạt động" bên trái, pill hai
   phần bên phải — **Check-in | + Bộ sưu tập**. Chỉ chủ trang thấy pill.
   Tiêu đề "Hoạt động" đã bỏ ngày 20/11 (`profile-home-plan.md`, mục 4);
   chủ dự án đưa lại ngày 1/12 vì nay nó có việc: gọi tên phần bên dưới
   và cân với pill. Quyết định 20/11 hết hiệu lực ở điểm này.
2. **Pill cùng kiểu trang quán** (`placeDetail/Actions`): nền thẻ, vạch
   chia mảnh, icon và chữ, không tô nền; cao `SECONDARY_CONTROL_H` (44).
   Check-in đứng trước và mang màu accent: nó là việc thường xuyên, tạo
   bộ sưu tập là việc hiếm.
3. **"+ Bộ sưu tập" mở form đang có** (`CollectionFormScreen`): không ảnh
   bìa trong form (chủ dự án, 22/11), lưu bằng dấu tích ở đầu trang.
   Tạo xong thì **vào thẳng trang bộ sưu tập mới**, nơi "Tìm địa điểm"
   (`collectionDetail/OwnEmpty`) nối tiếp. Hôm nay `leaveForm` quay về
   trang trước, trừ khi chọn Bạn bè.
4. **"Check-in" mở một sheet chọn địa điểm:** ô tìm theo tên; "Gần bạn";
   và một dòng cho quán chưa có trong app.
5. **Gần bạn = 5 quán gần nhất, trong tối đa 2 km.** Không tự chọn quán
   gần nhất. Không cho chỉnh bán kính; một dòng "Xem thêm quán gần đây"
   mở ra tới 15 quán. Tính trên máy từ toạ độ trong catalog (`lib/geo`),
   không gọi Google.
   Trần ban đầu là 300 m, nới tới 500 m khi bấm (mục 3 có số đo). Chủ
   dự án đổi thành **2 km** tối 1/12, ngay sau lần đầu chạy trên máy:
   số đo ở mục 3 lấy vị trí các quán làm chuẩn, còn người dùng thì hay
   đứng ở chỗ catalog thưa, nơi 300 m là một kệ trống cạnh một quán
   cách 400 m. Vì số dòng vẫn giữ ở 5, trần rộng không tốn gì ở chỗ
   dày (5 quán gần nhất vẫn là 5 quán đó). Cái giá: dòng thứ năm có thể
   cách gần 2 km, không còn là "chỗ tôi đang ngồi"; khoảng cách trên
   mỗi dòng là thứ nói ra điều đó.
6. **Không có quyền vị trí** thì "Gần bạn" nhường chỗ cho quán đã lưu và
   vừa xem; ô tìm vẫn dùng được.
7. **Quán chưa có trong app:** dùng lại luồng tìm và import của màn Tìm
   kiếm (`screens/search/google`, `fetch-place`), với các giới hạn nó đã
   có. Chỉ gọi Google khi người dùng bấm thêm. ~~Lượt tìm đó mang theo vị
   trí hiện tại để quán đang ngồi lên đầu.~~ Bỏ khi làm N4: xem bước đó.
8. **Check-in ở quán chưa duyệt: chỉ chủ nhân thấy cho tới khi duyệt**,
   với nhãn "Chờ duyệt" trên thẻ.

## 3. Số đo

Đo ngày 1/12/2026 trên các quán đã công khai: đứng tại một quán, số quán
khác trong bán kính (trung vị; trong ngoặc là phân vị 90).

| Bán kính | Sài Gòn (584) | Hà Nội (543) | Đà Lạt (157) | Đà Nẵng (99) |
|---|---|---|---|---|
| 100 m | 1 (5) | 1 (5) | 0 (2) | 0 (2) |
| 200 m | 3,5 (14) | 4 (12) | 1 (6) | 1 (3,2) |
| 300 m | 7 (24) | 9 (22,8) | 2 (12,4) | 1 (7) |
| 500 m | 20 (52) | 19 (43) | 6 (24) | 5 (14) |

Nhiều nhất trong 500 m: 71 quán (Sài Gòn và Hà Nội). Quán gần nhất,
trung vị: 74 m ở Sài Gòn, 78 m ở Hà Nội, 175 m ở Đà Lạt, 163 m ở Đà
Nẵng. Ở Sài Gòn 10% số quán có quán khác cách chưa tới 9 m.

Đọc ra: một bán kính cố định cho 71 dòng ở chỗ này và 1 dòng ở chỗ khác,
nên luật chính là **số quán**, bán kính chỉ là trần. 300 m là mức mà hơn
nửa số vị trí ở hai thành phố lớn có đủ 5 quán; 200 m thì chưa. Và 9 m
là lý do không tự chọn: GPS không tách nổi hai quán sát vách.

Giới hạn: vị trí quán được lấy làm đại diện cho vị trí người dùng, nên số
nghiêng về khu catalog dày. Sai số GPS trên máy chưa đo.

## 4. Đã cân nhắc và bỏ

- **Nút "+ Tạo" mở sheet chọn loại:** thêm một lần chạm cho hai lựa chọn.
- **Nút "+" giữa thanh tab:** bấm được từ mọi màn, nhưng thanh đã đủ năm
  mục.
- **Thanh trượt bán kính:** người dùng nghĩ bằng tên quán, không bằng
  mét; ô tìm đã làm việc đó cho cả thành phố.
- **Gợi ý gần bạn lấy từ Google:** mỗi lần mở sheet là một lần tính tiền
  (`tech-eval-app-store.md`, C2).
- **Check-in ở quán chưa duyệt công khai ngay:** quán chưa ai kiểm sẽ lên
  shelf của Khám phá, kể cả địa chỉ nhà riêng.
- **Bắt chờ duyệt mới được check-in:** ngõ cụt đúng lúc người dùng đang
  ngồi ở quán.

## 5. Hiện trạng đã đọc trong code (1/12/2026)

- Chính sách ghi của `checkins` không đòi quán đã công khai:
  `may_check_in` chỉ giới hạn 30 lượt một ngày và 10 phút một quán. Tác
  giả đã check-in được ở quán chưa duyệt.
- `person_checkins` lọc `is_published and review_status = 'approved'` cho
  mọi người xem, **kể cả chủ nhân**: check-in ở quán chưa duyệt hôm nay
  không hiện ở đâu. Quyết định 8 cần sửa chỗ này.
- `place_guest_reviews` có lọc quán công khai. `featured_checkins` cũng
  lọc, trong `_featured_visits` (đọc và giữ bằng test ở N5).
- Quán do người dùng import vào `is_published: false`
  (`_shared/import-place.ts`), 60 lượt tìm một tài khoản một ngày, 2.000
  lượt cả app (`fetch-place`).
- Trang quán chưa duyệt đã có lời cho chủ nhân ("Hiện chỉ bạn thấy địa
  điểm này…").

## 6. Các bước

Tất cả sau cờ `profile_create` cho tới khi N5 xong. Cờ đã bật cho mọi
người và gỡ khỏi code ngày 1/12/2026 (chủ dự án), sau khi N5 lên live.

- [x] **N1 — Hàng "Hoạt động" và pill.** Trên trang của mình
  (`person/Create`); nửa "+ Bộ sưu tập" mở form, tạo xong thì trang bộ
  sưu tập thay chỗ form (`leaveForm`, tham số `then: 'open'`). Nửa
  Check-in **tạm mở Tìm kiếm** cho tới N2. Vỏ pill dùng chung với trang
  quán (`actionStyles`).
  Đo bằng Inter (rộng hơn font của máy một chút), khoảng cách 12: tên và
  pill rộng 298 ở tiếng Anh, 330 ở tiếng Việt, 191 ở tiếng Trung, 401 ở
  tiếng Nhật; hàng có 331 trên máy 375pt và 349 trên máy 393pt. Tiếng
  Việt sát mép trên máy nhỏ, tiếng Nhật tràn trên cả hai, nên hàng
  xuống dòng: pill nằm dưới tên. Chưa xem trên máy thật.
- [x] **N2 — Sheet chọn địa điểm, không cần vị trí.**
  `person/CheckinPicker`: ô tìm theo tên trong catalog, và trước khi gõ
  là hai kệ, mỗi kệ tối đa 5 quán — **Đã từng đến** (theo check-in cũ,
  mới nhất trước) rồi **Đã lưu**. Chọn một quán thì check-in được ghi
  bằng đúng tay của trang quán (`useCheckIn`) và sheet ghi chú, ảnh mở
  ra sau đó.
  Khác với bản kế hoạch ban đầu: không có kệ "vừa xem", vì app không lưu
  danh sách quán vừa mở (chỉ lưu từ khoá đã tìm); thay bằng "đã từng
  đến". Một lần chạm vào dòng là check-in luôn, như nút trên trang quán,
  không hỏi lại; chạm nhầm thì gỡ từ menu của thẻ. Tìm trong catalog của
  thành phố đang chọn.
  Cùng PR: hàng "Hoạt động" bỏ lề riêng (tên sát mép trái, pill sát mép
  phải của trang), theo ảnh chụp của chủ dự án ngày 1/12.
- [x] **N3 — Gần bạn.** `person/useNearFix` và `checkinPicks.nearby`: 5
  quán gần nhất trong 2 km (ban đầu 300 m, xem quyết định 5), mỗi dòng
  có khoảng cách, "Xem thêm quán gần đây" mở tới 15 dòng và chỉ hiện
  khi có thêm quán để xem. Quán đã ở mục Gần bạn thì không lặp lại ở hai kệ dưới.
  **Quyền vị trí không bị hỏi khi mở sheet:** đã cho phép thì có Gần bạn
  ngay; chưa thì có một dòng "Quán gần bạn", bấm vào mới hiện câu hỏi
  của hệ điều hành. Từ chối, hoặc không lấy được vị trí, thì sheet như
  N2.
  Vị trí: lấy lần định vị máy đang giữ nếu chưa quá 2 phút và sai số
  dưới 100 m, không thì định vị mới ở mức "trăm mét". Đây là giới hạn
  chọn, chưa đo trên máy.
  Chính sách (`lib/legal.ts`, trang `privacy.html`): mục "Vị trí của bạn
  và bản đồ" từ ba chỗ thành bốn, thêm "Địa điểm gần bạn" — chỉ trên
  điện thoại, cho sắp theo khoảng cách (đã có từ trước, chưa được nêu)
  và cho check-in. Ngày hiệu lực 1/12/2026.
  Cùng PR (chủ dự án, 1/12): trang của người khác có tiêu đề "Hoạt
  động", không có pill (`FeedName`), sau cùng cờ.
- [x] **N4 — Quán chưa có.** Trong sheet, dưới kết quả của một cái tên
  đã gõ: "Thêm “…”" hỏi Google Maps bằng đúng hook và các dòng của màn
  Tìm kiếm (`useCandidates`, `GoogleAsk`, `CandidateRow`), với các giới
  hạn sẵn có. Bấm một kết quả mới thì quán được thêm rồi check-in luôn;
  kết quả mà catalog đã có dưới tên khác thì dòng ghi "Đã có trên City
  Crew" và nút của nó là "Check-in".
  **Không gửi vị trí cho Google**, khác quyết định 7 ban đầu: gõ đủ tên
  là ra quán, mỗi dòng đã có khoảng cách, và gửi vị trí cho việc này là
  thêm một điều chính sách phải nêu. `fetch-place` và `import-place.ts`
  không đổi.
  Cùng PR, từ ảnh chụp của chủ dự án tối 1/12: **sheet đứng trên bàn
  phím** (trước đó bàn phím che hết sheet khi chạm ô tìm), và các dòng
  trong sheet hết bị thụt hai lần lề (lỗi của N2–N3, thấy trong code).
  Cho tới N5, check-in ở quán vừa thêm chưa hiện ở đâu cả.
- [x] **N5 — Chờ duyệt.** Migration
  `20261201100000_checkin_pending_place.sql`: `person_checkins` trả cả
  check-in ở quán chưa duyệt **cho chính chủ**, kèm cột `pending`; thẻ
  mang nhãn "Chờ duyệt" (cùng chữ với pill của quán, `ReviewBadge`) thay
  cho nhãn Công khai/Bạn bè, và dòng "Chỉ bạn thấy cho tới khi City Crew
  duyệt địa điểm này." Test `checkin_pending_place_test.sql` giữ cả ba
  hàm đọc: bạn bè, người lạ, shelf Khám phá và đánh giá của quán đều
  không có nó, kể cả với chính chủ ở hai hàm sau; duyệt xong thì có hết.
  Khác kế hoạch ở một điểm: chỉ quán `review_status = 'pending'` mới được
  trả. Quán bị gỡ hoặc bị `flagged` không "chờ" gì cả, nên vẫn không
  hiện, như trước. Bản app cũ đọc hàm mới sẽ vẽ thẻ không có nhãn.
  Cờ `profile_create` gỡ ở PR kế tiếp.

### Thành phố mà sheet check-in trả lời (2/12/2026)

Sheet lấy quán của **thành phố nơi máy đang đứng**, không phải thành phố
đang chọn ở Khám phá: tâm gần nhất trong số các thành phố mà vị trí nằm
trong bán kính (`cityAt`, `checkinPicks.ts`). Áp cho cả bốn danh sách —
Gần bạn, tìm theo tên, Đã từng đến, Đã lưu — và cho tìm trên Google.
Chưa có vị trí, hoặc đứng ngoài mọi thành phố, thì vẫn theo Khám phá.

Lý do: đứng ở Hà Nội khi Khám phá còn để Sài Gòn, sheet báo "chưa có
quán nào trong 2 km" và gõ tên quán cũng không ra — đọc như app thiếu
quán. Catalog của thành phố kia được tải lần đầu khi cần
(`useCatalogIn`); trong lúc chờ, mục Gần bạn vẫn hiện "đang tìm" chứ
không báo trống. Vị trí vẫn không rời máy; thứ máy chủ thấy là một yêu
cầu catalog của thành phố đó, như khi đổi thành phố bằng tay.

## 7. Còn mở

1. ~~Bộ sưu tập rỗng có lên feed của Trang cá nhân không.~~ Không, cho
   tới khi có địa điểm đầu tiên (chủ dự án, 1/12). List công khai rỗng
   đã ẩn với người khác từ 20/11 (`listsOn`); list rỗng chia sẻ cho bạn
   bè thì chưa, nay ẩn cùng một luật. Trên trang của chính chủ, thẻ đó
   mang nhãn "Chưa có địa điểm" thay cho Công khai/Bạn bè, kèm dòng
   "Chưa ai thấy cho tới khi có địa điểm đầu tiên." Loại: chặn tạo list
   rỗng, vì luồng từ Trang cá nhân là tạo trước, thêm quán sau. Đo trên
   live hôm đó: 82 list công khai của người dùng, 0 rỗng; 35 không công
   khai, 2 rỗng.
2. Khi quán được duyệt, có báo cho người đã check-in không.
3. ~~Trang của người khác: chỗ của pill để trống, hay dành cho việc khác.~~
   Tiêu đề "Hoạt động" đứng một mình, không pill (chủ dự án, 1/12).
