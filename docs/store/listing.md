# App Store listing — nội dung ba thứ tiếng

Điền vào App Store Connect → App Information / Version Information.
Giới hạn ký tự của Apple ghi cạnh từng mục; các bản dịch đã đếm để lọt giới hạn.

**Chiến lược ngôn ngữ:** English (U.S.) là ngôn ngữ chính — đó là bản dự phòng
cho toàn thế giới và là bản reviewer của Apple đọc. Thêm localization tiếng Việt
(phần lớn người dùng) và tiếng Nhật (tuỳ, bản dịch đã có). Một bộ screenshots
dùng chung cho mọi ngôn ngữ.

## Tên app (30 ký tự)

- EN/VI/JA chung: `City Crew`

## Subtitle (30 ký tự)

- EN (26/30): `City guides, lists & plans`
- VI 1.0.8 (27/30): `Cafe, quán ăn & đi đâu chơi` — ba cụm người Việt gõ thật; bản cũ chưa từng lên store vì VI chưa có localization
- VI cũ (30/30): `Cẩm nang, danh sách & kế hoạch`
- JA: `街ガイド・リスト・プラン`

Từ 1.0.5 subtitle không gắn với một nước: app có Melbourne từ 1.0.4, và
"Vietnam city guide" làm người ở Melbourne lướt qua. Subtitle vẫn được lập chỉ
mục với trọng số cao, nên nó mang ba từ người ta gõ ("city guide", "lists",
"plans"); `vietnam` chuyển xuống keywords. Bản cũ (≤1.0.4): `Vietnam city
guide & plans`.

## Promotional text (170 ký tự — đổi được không cần review)

- EN 1.0.8 (161/170): `Hand-picked cafés, restaurants and bars across Vietnam and Melbourne. Check in where you went, keep lists from people who actually go, and plan the day you pick.`
- VI 1.0.8 (146/170): `Quán cà phê, nhà hàng và bar chọn lọc ở Việt Nam và Melbourne, danh sách từ người đi thật, check-in nơi bạn đã đến, và kế hoạch cho ngày bạn chọn.`
- EN (1.0.4 → 1.0.7): `Hand-picked cafés, restaurants and bars across Vietnam and Melbourne, lists from people who actually go, and a plan for the day you pick.`
- VI cũ (chưa dùng, còn ghi "năm thành phố"): `Quán cà phê, nhà hàng và bar được chọn tay ở năm thành phố Việt Nam, danh sách từ người đi thật, và kế hoạch cho đúng ngày bạn chọn.`
- JA: `ベトナム5都市の厳選スポット、実際に通う人のリスト、そして選んだ日のプラン。`

## Description

Ba dòng đầu là phần người dùng đọc trước khi bấm "more", nên câu đầu nói ngay
app là gì và phủ những đâu, câu thứ hai gỡ rào cản lớn nhất (không cần tài
khoản).

**Giọng văn:** câu ngắn, động từ thường, chi tiết cụ thể. Tránh nhịp ba vế và
lối "không phải X, chỉ là Y" — nghe như quảng cáo máy viết, và người đọc App
Store nhận ra ngay.

**Hai thứ tuyệt đối không được viết sai:**

- **Không viết "tonight"/"tối nay".** App cho chọn **ngày bất kỳ** và **ban ngày
  hoặc buổi tối** (`TimeOfDay = 'day' | 'evening'` trong `lib/trip.ts`). Nói
  "tối nay" là thu hẹp sai một nửa tính năng.
- **Không viết "walkable"/"đi bộ được".** Planner *phạt theo khoảng cách*
  (`KM_PENALTY` trong `lib/planner.ts`) để các điểm gần nhau, và tôn trọng giờ
  mở cửa — nhưng không hứa đi bộ được. Nói "gần nhau" và "đang mở cửa" là đúng
  với những gì mã thật sự làm.
- **Số thành phố phải khớp `cities.is_active` có địa điểm.** Câu mở đầu từng
  nói "five Vietnamese cities" trong khi DB đã có Vũng Tàu và Melbourne
  active (#586/#587) — Melbourne còn làm sai cả chữ "Vietnamese". Kiểm bằng
  câu SQL ở mục "Phạm vi phủ" trước mỗi lần nộp; một thành phố active nhưng
  0 địa điểm (Hải Phòng lúc viết) thì **tắt** `is_active` trước khi nộp chứ
  không kể vào description.
- **Không viết giá** — Apple cấm đưa thông tin giá vào metadata.
- **Không viết "one-time code"/"mã một lần"/"không mật khẩu".** App đăng nhập
  bằng **email + mật khẩu** (`supabase.auth.signInWithPassword`, xem
  `app/src/lib/auth.tsx`). Mã một lần chỉ còn ở khôi phục mật khẩu — đăng ký
  **không** gửi mã xác nhận nào, địa chỉ được auto-confirm trên project này
  (`confirmation_sent_at` NULL với cả 17 tài khoản trong `auth.users`), nên
  đừng viết ngược lại ở đây lẫn trong `review-notes.md`. Cả ba bản dịch đã
  từng viết sai cách đăng nhập và bản EN đã lên App Store Connect — mô tả sai
  chỗ đó là guideline 2.3.1.

### EN

```
City Crew is a hand-picked guide to Ho Chi Minh City, Hanoi, Da Nang, Hoi An,
Hue, Da Lat, Hai Phong, Ninh Binh and Vung Tau in Vietnam, and Melbourne. No
account needed to look around.

PLACES
Cafés, restaurants, bars and places worth going out of your way for. Our
editors check every one before it appears, so the list stays short and
stays good. See them as a list or as pins on a map, sort by what is nearest
or best rated, and open one for its hours, photos and a map of where it is.
The app opens on the city nearest you.

COLLECTIONS
Lists made by people who actually go: where to take a date, where to bring
six friends, which cafés are worth the ride. Browse them, or sign in and
make your own.

PLANS
Pick a day, say whether you are going out in the afternoon or the evening,
and say who is coming. You get a short route: places near each other, in
an order that gets you to each one while it is open. Edit it, save it,
send it to the people coming with you.

YOUR CREW
Add friends, invite them to a trip, see what they have been saving. Easier
than five people pasting links into a group chat.

PRIVACY
Browsing needs no account. Signing in takes an email address and a
password. Your location is used on the phone to pick the nearest city and
to sort places by distance. When you set where a plan starts, it goes
through our server to Google to name the street — and it is never stored.
No ads, no tracking.
You can delete your account from inside the app.

More cities are on the way.
```

### VI

```
City Crew là cẩm nang chọn tay cho TP. Hồ Chí Minh, Hà Nội, Đà Nẵng, Hội An,
Huế, Đà Lạt, Hải Phòng, Ninh Bình và Vũng Tàu ở Việt Nam, cùng Melbourne.
Không cần tài khoản để xem.

KHÁM PHÁ
Quán cà phê, nhà hàng, bar và những nơi đáng đi xa một chút. Ban biên tập
duyệt từng chỗ trước khi lên app, nên danh sách ngắn mà chỗ nào cũng đáng.
Xem dạng danh sách hoặc ghim trên bản đồ, sắp theo gần nhất hay điểm cao
nhất, mở một chỗ để thấy giờ mở cửa, ảnh và bản đồ tới đó. Mở app là vào
đúng thành phố gần bạn nhất.

BỘ SƯU TẬP
Danh sách do người đi thật lập: chỗ nào hợp buổi hẹn, chỗ nào chứa được sáu
người, quán cà phê nào đáng chạy xe tới. Xem của người khác, hoặc đăng nhập
rồi tự lập.

KẾ HOẠCH
Chọn ngày, chọn đi ban ngày hay buổi tối, cho biết đi với ai. App trả về một
lộ trình gọn: các điểm gần nhau, xếp theo thứ tự sao cho tới nơi nào cũng
đang mở cửa. Sửa lại, lưu, gửi cho những người cùng đi.

HỘI CỦA BẠN
Thêm bạn bè, mời họ vào chuyến đi, xem họ đang lưu gì. Đỡ hơn nhiều so với
năm người dán link vào nhóm chat.

RIÊNG TƯ
Xem không cần tài khoản. Đăng nhập chỉ cần email và mật khẩu. Vị trí được
dùng ngay trên máy để chọn thành phố gần nhất và sắp địa điểm theo khoảng
cách. Khi bạn chọn điểm bắt đầu cho kế hoạch, vị trí đi qua máy chủ của
chúng tôi tới Google để lấy tên đường — và không bao giờ được lưu. Không
quảng cáo, không theo dõi. Bạn có thể
tự xoá tài khoản ngay trong app.

Các thành phố khác sẽ sớm có mặt.
```

### JA

```
City Crewは、ベトナムのホーチミン市、ハノイ、ダナン、ホイアン、フエ、ダラット、
ハイフォン、ニンビン、ブンタウ、そしてメルボルンの厳選ガイドです。アカウント
なしで閲覧できます。

さがす
カフェ、レストラン、バー、少し足を延ばす価値のある場所。編集部が一軒ずつ確認
してから掲載するので、リストは短く、質は高いまま。リストでも地図のピンでも見ら
れ、近い順・評価順に並べ替え、開けば営業時間と写真と場所の地図。アプリを開けば、
いちばん近い街から。

コレクション
実際に通う人がつくるリスト:デートに使える店、六人で入れる店、わざわざ行く価値
のあるカフェ。人のリストを見るのも、サインインして自分でつくるのも自由。

プラン
日付を選び、昼か夜かを選び、誰と行くかを伝える。近い場所どうしをまとめ、着いた
ときに開いている順番に並べた短いルートが返ってきます。編集して、保存して、一緒
に行く人に送る。

あなたのクルー
友だちを追加し、旅に誘い、保存したスポットを見る。五人がグループチャットにリン
クを貼り合うより、ずっと楽です。

プライバシー
閲覧にアカウントは不要。サインインはメールアドレスとパスワードだけです。
位置情報は最寄りの街を選び、近い順に並べるために端末上で使います。プランの
出発地を決めるときは、通りの名前を調べるため当社のサーバーを通じてGoogleに
送られますが、保存されることはありません。
広告なし、トラッキングなし。アカウントはアプリ内で削除できます。

対応都市は今後さらに増えます。
```

## Keywords (100 ký tự, phân cách bằng dấu phẩy, KHÔNG có dấu cách sau dấu phẩy)

Không lặp từ đã có trong tên/subtitle — Apple đã lập chỉ mục những từ đó rồi,
lặp lại là phí ký tự. Tên thành phố là từ khoá đáng giá nhất: người ta tìm
"da nang cafe" nhiều hơn tìm "curated guide". Bản 1.0.4 thêm `vungtau`,
`melbourne`, `map` và bỏ `itinerary`, `weekend` để lọt 100 ký tự; VI/JA chưa
có localization trên App Store Connect nên chưa cần cập nhật.

Từ 1.0.8 bật localization **Tiếng Việt** trên App Store Connect (ảnh vẫn dùng bộ
EN), nên VI có keyword riêng 100 ký tự. EN giữ `travel` (owner, 12/10/2026);
thêm `coffee`, `checkin`, `itinerary` cho tính năng check-in và kế hoạch; bỏ
`vungtau`, `nightlife`, `food` để vừa 100.

- EN 1.0.8 (99/100): `vietnam,saigon,hanoi,danang,dalat,hue,melbourne,cafe,coffee,restaurant,bar,checkin,itinerary,travel`
- VI 1.0.8 (96/100): `sài gòn,hà nội,đà nẵng,đà lạt,huế,quán cà phê,quán ăn,đi đâu,check in,quán bar,hẹn hò,lịch trình`
- EN 1.0.5 (97/100): `vietnam,saigon,hanoi,danang,dalat,hue,vungtau,melbourne,cafe,restaurant,bar,nightlife,travel,food` — `vietnam` vào vì subtitle mới không còn nó; bỏ `date,map` cho đủ chỗ.
- EN ≤1.0.4 (99/100): `saigon,hanoi,danang,dalat,hue,vungtau,melbourne,cafe,restaurant,bar,nightlife,travel,food,date,map`
- VI nháp cũ (96/100): `sài gòn,hà nội,đà nẵng,đà lạt,huế,quán cà phê,nhà hàng,ăn uống,đi chơi,hẹn hò,cuối tuần,địa điểm`
- JA (54/100): `ホーチミン,ハノイ,ダナン,ダラット,フエ,ベトナム,カフェ,レストラン,旅行,グルメ,デート,週末,プラン`

## Release notes v1.0 (What's New)

- EN: `First release. Hand-picked places in Ho Chi Minh City, Hanoi, Da Nang, Da Lat and Hue, lists from people who go there, and plans for the day you pick.`
- VI: `Bản phát hành đầu tiên. Địa điểm chọn tay ở TP.HCM, Hà Nội, Đà Nẵng, Đà Lạt và Huế, danh sách từ người đi thật, và kế hoạch cho ngày bạn chọn.`
- JA: `初回リリース。ホーチミン市、ハノイ、ダナン、ダラット、フエの厳選スポット、実際に通う人のリスト、選んだ日のプラン。`

## Release notes v1.0.1 (What's New)

Build 9. Viết từ các PR đã merge sau commit "The next build is 1.0.1", chỉ giữ
những gì người dùng nhận thấy. Mẫu cho các lần sau: dòng đầu là lợi ích lớn
nhất (người đọc thường chỉ thấy 2–3 dòng trước "more"), rồi vài gạch đầu dòng
bằng chữ thường ngày; không từ nội bộ (Sketching, OTA, Edge Function), không
chỉ "Bug fixes and improvements", không hứa tính năng tương lai. Giới hạn 4000
ký tự; ba bản cùng nội dung. What's New chỉ sửa được khi nộp version mới —
Promotional text thì sửa lúc nào cũng được.

### EN

```
Plans and reminders you can count on.

• Everyone going on a trip now gets the evening-before reminder — not just the person who planned it. Leave a trip and its reminder goes too.
• City Crew now follows you to the right city when you open the app or sign out, instead of staying on the last one.
• Place photos load faster and stay put.
• Clearer messages when something goes wrong: if places can't load, you can try again right there, and adding a new place asks you to sign in first.
• Smoother Crew and Activity: no more double taps, and you're told when something doesn't save.
• Better VoiceOver support across buttons and filters.
```

### VI

```
Kế hoạch và nhắc nhở đáng tin cậy hơn.

• Mọi người trong chuyến đi đều nhận nhắc nhở tối hôm trước — không chỉ người lên kế hoạch. Rời chuyến đi thì nhắc nhở cũng tự huỷ.
• City Crew tự chuyển đúng thành phố bạn đang ở khi mở app hoặc đăng xuất, thay vì giữ thành phố cũ.
• Ảnh địa điểm tải nhanh hơn và không còn bị mất.
• Thông báo rõ ràng hơn khi có lỗi: không tải được địa điểm thì có nút thử lại ngay tại chỗ, và thêm địa điểm mới sẽ mời bạn đăng nhập trước.
• Crew và Hoạt động mượt hơn: không còn bấm hai lần, và app báo khi thao tác chưa lưu được.
• Hỗ trợ VoiceOver tốt hơn cho các nút và bộ lọc.
```

### JA

```
プランとリマインダーがより確実に。

• 旅程の前夜のリマインダーが、プランを立てた人だけでなく参加する全員に届くようになりました。旅程から抜けるとリマインダーも消えます。
• アプリを開いたときやサインアウトしたときに、今いる街へ自動で切り替わるようになりました。
• スポットの写真がより速く表示され、消えなくなりました。
• エラー時の表示をわかりやすく：スポットを読み込めないときはその場で再試行でき、新しいスポットを追加するときはまずサインインを案内します。
• クルーとアクティビティの操作がスムーズに：二重タップを防ぎ、保存できなかったときはお知らせします。
• ボタンやフィルターの VoiceOver 対応を改善しました。
```

## Release notes v1.0.2 (What's New)

Viết từ các PR merge sau build 9 (#523 → #542), cùng quy tắc như v1.0.1.
Bản này là build native mới vì #525 thêm config plugin của react-native-maps
(Google Maps SDK) — OTA không mang được.

### EN

```
Pick where your day starts on a real map.

• Planning a trip now opens a Google map: search any place or drop a pin, and the plan starts from there. Your pin keeps the name you gave it.
• Place cards show the day at a glance: a bar under the photo shows when a place is open, the closing hour appears only when it's near, and a closed place says when it opens.
• Cleaner cards and screens: the vibe sits next to the district, trip and profile options are laid out as a grid, and every switch lines up with its row.
• Shorter dates that fit on small phones: "Saturday, Sep 12".
```

### VI

```
Chọn điểm bắt đầu ngày của bạn trên bản đồ thật.

• Lên kế hoạch chuyến đi giờ mở bản đồ Google: tìm địa điểm hoặc thả ghim, kế hoạch bắt đầu từ đó. Ghim giữ đúng tên bạn đặt.
• Thẻ địa điểm cho thấy cả ngày: thanh dưới ảnh hiện giờ mở cửa, giờ đóng chỉ hiện khi sắp đóng, và quán đang đóng ghi rõ mấy giờ mở lại.
• Thẻ và màn hình gọn hơn: vibe nằm cạnh quận, tuỳ chọn chuyến đi và hồ sơ xếp thành lưới, công tắc thẳng hàng với dòng của nó.
• Ngày tháng ngắn hơn để vừa màn hình nhỏ.
```

### JA

```
一日の出発地点を、本物の地図で選べます。

• 旅程の作成で Google マップが開きます。場所を検索するかピンを置けば、そこからプランが始まります。ピンには付けた名前がそのまま残ります。
• スポットのカードで一日がひと目でわかります。写真の下のバーが営業時間を示し、閉店時刻は間近になったときだけ表示、閉まっている店は開く時刻を表示します。
• カードと画面をすっきりと。雰囲気タグは地区の横に、旅程とプロフィールの選択肢はグリッドに、スイッチは行の中央に揃えました。
• 小さな画面に収まる短い日付表記。
```

## Release notes v1.0.3 (What's New)

Viết từ các PR merge sau build 1.0.2 (#544 → #558), cùng quy tắc như v1.0.1.
Build native mới chứ không phải OTA: #545 nâng patch của Expo và các native
module đi kèm, nên bundle JS mới không khớp với binary đang ở ngoài store.

Hai PR về dữ liệu (#556 sửa thành phố sai, #557 chuẩn hoá tên khi import) cố ý
không có mặt ở đây — chúng đã tới người dùng ngay lúc chạy, không đợi bản này,
nên viết vào What's New của build này là nói sai thời điểm.

### EN

```
See every place on a map, and put the list in the order you want.

• Explore has a map: switch from the list and every place becomes a pin on Google's map. Tap one and its card slides up along the edge.
• Sort and filter what you see: nearest first, highest rated, open now — and your saved places on their own.
• The heading and its sort button stay with you as you scroll, so the control is there when you want it.
• Places with the same rating now order by how many people voted, so a score a thousand people agree on comes first.
• A list you publish yourself now shows up in Explore and in search, where it was invisible to you alone.
```

### VI

```
Xem mọi địa điểm trên bản đồ, và sắp danh sách theo ý bạn.

• Explore có bản đồ: chuyển từ danh sách sang và mỗi địa điểm thành một ghim trên bản đồ Google. Chạm một ghim, thẻ của nó trượt lên dọc mép màn hình.
• Sắp xếp và lọc thứ bạn đang xem: gần nhất, điểm cao nhất, đang mở cửa — và riêng những nơi bạn đã lưu.
• Tiêu đề cùng nút sắp xếp đi theo bạn khi cuộn, nên cần là có ngay.
• Các địa điểm cùng điểm đánh giá giờ xếp theo số lượt bình chọn, nên nơi được cả nghìn người đồng ý sẽ đứng trước.
• Danh sách bạn tự publish giờ hiện trong Explore và trong tìm kiếm — trước đây chỉ mình bạn là không thấy nó.
```

### JA

```
すべてのスポットを地図で。リストの並び順も思いのままに。

• Explore に地図が加わりました。リストから切り替えると、すべてのスポットが Google マップ上のピンになります。ピンをタップすると、そのカードが画面の端に沿って現れます。
• 表示中のスポットを並べ替え・絞り込みできます。近い順、評価の高い順、営業中 — 保存したスポットだけの表示も。
• 見出しと並べ替えボタンはスクロールしても画面に残るので、使いたいときにすぐ押せます。
• 評価が同点のスポットは投票数の多い順になりました。千人が支持する評価が先に出ます。
• 自分で公開したリストが Explore と検索に表示されるようになりました。これまで見えていなかったのは公開した本人だけでした。
```

## Release notes v1.0.4 (What's New)

Viết từ các PR merge sau build 1.0.3 (20) — #565 → #690, 124 PR. Build native
mới: #545-kiểu lần thứ ba (expo 57.0.24 → 57.0.25 cùng bốn module), nên OTA
không mang được; tag `v1.0.4` cho workflow release. `app.json` đã lên 1.0.4
ở #681 vì Apple đóng train 1.0.3 ngay khi duyệt.

Không có mặt ở đây dù có trong build: mọi PR về Data Desk (#621–#649, guide
grant, blurb source), tracing (#674–#680), test (#619–#629, #677) — người
dùng không thấy. Sketch/deck (#658–#676) gộp thành một dòng vì với người đọc
đó là một thứ: màn hình chờ khi tạo plan.

### EN

```
Three more cities, and a place page you can read at a glance.

• Now in Vung Tau, Melbourne and more of Vietnam — pick a city from the new city sheet, or let the phone choose.
• A place's page shows where it is on a map, with directions one tap away. Photos, hours and address sit in one card.
• Opening hours follow the city's own clock, so a café in Melbourne reads right from anywhere.
• Map pins now show the place's photo, and the day's first stop is marked on the map.
• Planning a trip: watch the day being put together, then swipe through all three ways to spend it before you pick one.
• Works at the smallest text size and the largest: every row fits.
```

### VI

```
Thêm ba thành phố, và trang địa điểm đọc được trong một cái nhìn.

• Có thêm Vũng Tàu, Melbourne và nhiều nơi khác — chọn thành phố trong bảng mới, hoặc để điện thoại tự chọn.
• Trang địa điểm cho thấy chỗ đó trên bản đồ, chỉ đường trong một chạm. Ảnh, giờ mở cửa và địa chỉ nằm chung một thẻ.
• Giờ mở cửa tính theo múi giờ của thành phố, nên quán ở Melbourne hiện đúng dù bạn ở đâu.
• Ghim trên bản đồ giờ là ảnh của địa điểm, và điểm dừng đầu tiên trong ngày được đánh dấu.
• Lên kế hoạch: xem ngày của bạn được ghép lại, rồi lướt qua cả ba cách đi trước khi chọn.
• Vừa vặn ở cỡ chữ nhỏ nhất lẫn lớn nhất: hàng nào cũng đủ chỗ.
```

### JA

```
3都市を追加。スポットのページはひと目で読めるように。

• ブンタウ、メルボルンなどが加わりました。新しい都市シートから選ぶか、端末におまかせ。
• スポットのページに地図が入り、ワンタップで経路案内へ。写真・営業時間・住所は一枚のカードに。
• 営業時間はその街の時計で表示。メルボルンのカフェもどこから見ても正しい時間に。
• 地図のピンはスポットの写真になり、その日の最初の目的地に印がつきます。
• 旅程の作成では、一日が組み立てられていく様子を見てから、3つの過ごし方をスワイプして選べます。
• いちばん小さい文字サイズでも、いちばん大きくても、すべての行が収まります。
```

## Release notes v1.0.5 (What's New)

Viết từ các PR merge sau build 1.0.4 (23) — #692 → #783. `app.json` lên
1.0.5 ở #715 (Apple đóng train 1.0.4 khi duyệt). Không có mặt ở đây: Data
Desk, test, docs, RLS (#714), privacy policy (#707 — nằm ở Description và
Notes, không phải What's New). Tab đổi tên (#778–#780) phải có: người đã cài
1.0.4 mở app sẽ thấy tab của mình đổi chỗ.

### EN

```
Plans you can shape, places you can find.

• New tabs: Explore is where you plan a day out; Places holds the catalog, as a list or a map.
• Plans start from wherever you are, with a picture and a reason for every stop.
• Hold and drag to reorder places in a collection, your collections, and the stops in a plan.
• A second reminder on the day of your trip, two hours before the first stop.
• Short tips point out what's new the first time you meet it.
• A tidier profile, and every city's front page has its own verse.
• Steadier: if one screen fails, the rest of the app keeps working.
```

### VI

```
Kế hoạch theo ý bạn, địa điểm dễ tìm hơn.

• Tab mới: Khám phá là nơi lên kế hoạch cho một ngày đi chơi; Địa điểm chứa danh sách quán, xem dạng list hoặc bản đồ.
• Kế hoạch bắt đầu từ chỗ bạn đang đứng, mỗi điểm dừng có ảnh và lý do nên ghé.
• Giữ và kéo để sắp xếp địa điểm trong bộ sưu tập, các bộ sưu tập, và các điểm dừng trong kế hoạch.
• Thêm một lời nhắc vào đúng ngày đi, hai tiếng trước điểm dừng đầu tiên.
• Mẹo ngắn chỉ ra cái mới ngay lần đầu bạn gặp.
• Trang cá nhân gọn hơn, và mỗi thành phố có một câu thơ riêng ở trang đầu.
• Ổn định hơn: một màn hình lỗi không kéo cả app theo.
```

### JA

```
自分で組めるプラン、見つけやすいスポット。

• タブを一新：「探索」で一日の予定を立て、「スポット」で一覧と地図を見られます。
• プランは今いる場所から始まり、立ち寄り先ごとに写真と理由が付きます。
• 長押しでドラッグ：コレクション内のスポット、コレクション、プランの立ち寄り先を並べ替え。
• 当日のリマインダーを追加（最初の立ち寄り先の2時間前）。
• 新しい機能は初めて出会ったときに短いヒントで紹介。
• プロフィールを整理し、各都市のトップに専用のことばを。
• 安定性の向上：ひとつの画面でエラーが起きても、アプリ全体は止まりません。
```

## Release notes v1.0.6 (What's New)

Viết từ các PR merge sau build 1.0.5 (26) — #785 → #809. Build native mới:
expo 57.0.26 → 57.0.27 cùng expo-constants, expo-notifications, expo-updates,
nên OTA không mang được; tag `v1.0.6`. `app.json` lên 1.0.6 trong PR này vì
Apple đóng train 1.0.5 khi duyệt. Không có mặt ở đây: refactor component
(#785–#789), prune-photos (#802, phía server), test. Privacy policy đổi ngày
hiệu lực ở #809 (lưu ai đã sao chép list) — nằm trong policy, không phải
What's New.

### EN

```
• Activity is now on Profile, under Friends: see who liked your collections and who saved a copy of them.
• The Trips tab shows a dot on the day of a trip.
• Adding a photo now shows a spinner while it uploads.
• Profile: simpler icons, and the city row shows only your current city.
• Vietnamese dates now use the short month format (T9, T10).
```

### VI

```
• Mục Hoạt động nay nằm trong tab Cá nhân, dưới Bạn bè: xem ai đã thích và ai đã lưu bản sao bộ sưu tập của bạn.
• Tab Chuyến đi hiện một chấm vào ngày có chuyến đi.
• Khi thêm ảnh, nút hiện vòng xoay trong lúc tải lên.
• Tab Cá nhân: biểu tượng đơn giản hơn, dòng thành phố chỉ hiện thành phố bạn đang ở.
• Ngày tháng tiếng Việt dùng dạng tháng rút gọn (T9, T10).
```

### JA

```
• プロフィールの「友達」の下にアクティビティを追加：コレクションへのいいねと、コピーを保存した人を確認できます。
• 旅程がある日は「旅程」タブにドットを表示。
• 写真の追加中、ボタンにスピナーを表示。
• プロフィール：アイコンをシンプルにし、都市の行は現在の都市のみを表示。
• ベトナム語の日付で月を短い形式（T9、T10）で表示。
```

## Release notes v1.0.7 (What's New)

Viết từ các PR merge sau build 1.0.6 (30) — #812 → #880. Không đổi native
module (package.json giữ nguyên) nhưng vẫn build mới để bản trên store chứa
đủ code; `app.json` lên 1.0.7 vì Apple đóng train 1.0.6 khi duyệt. Check-in
bật bằng flag `place_checkin` (đang on). Không có mặt ở đây: test/smoke suite
(#842–#858), Edge Function tests (#834–#840), audit tên quán (#817).

### EN

```
• Check in at a place to mark that you went. Your check-ins are on Profile, by month, with search and filters.
• Pick a theme in Profile > Theme: eight new looks, from Coffee and Rose to Midnight and Cosmic.
• A new tab bar: icons only, with a pill that slides to the tab you pick.
• Add several photos to a place at once.
• Sign in from a bookmark, a like or Save, and the app finishes what you started, on the same tab.
• Plans: a "Current location" row to start from where you are, and only lists with places in that city are offered.
• Easier to read and tap: higher-contrast text in dark mode and larger touch targets.
```

### VI

```
• Check-in tại một địa điểm để đánh dấu bạn đã đến. Danh sách check-in nằm trong tab Cá nhân, theo tháng, có tìm kiếm và bộ lọc.
• Chọn giao diện ở Cá nhân > Theme: tám bảng màu mới, từ Nâu cafe, Hồng đến Xanh than, Vũ trụ.
• Thanh tab mới: chỉ còn biểu tượng, với một viên nền trượt theo tab bạn chọn.
• Thêm nhiều ảnh cho một địa điểm trong một lần.
• Đăng nhập từ nút lưu, thích hoặc Lưu, app làm tiếp việc bạn đang làm, ngay trên tab đó.
• Kế hoạch: thêm dòng "Vị trí hiện tại" để bắt đầu từ chỗ bạn đứng, và chỉ gợi ý những list có địa điểm ở thành phố đó.
• Dễ đọc, dễ chạm hơn: chữ ở chế độ tối rõ hơn, vùng chạm lớn hơn.
```

### JA

```
• スポットでチェックインして、訪れた記録を残せます。チェックインはプロフィールに月ごとに表示され、検索と絞り込みもできます。
• プロフィール > テーマで見た目を選べます：コーヒー、ローズからミッドナイト、コズミックまで8種類を追加。
• 新しいタブバー：アイコンのみになり、選んだタブへピルがスライドします。
• スポットに写真をまとめて追加できます。
• 保存やいいねからサインインすると、続きの操作を同じタブで完了します。
• プラン：「現在地」から開始できる行を追加し、その都市にスポットがあるリストだけを表示。
• 読みやすく、押しやすく：ダークモードの文字コントラストを上げ、タップ領域を拡大。
```

## Release notes v1.0.8 (What's New)

Viết từ các PR merge sau build 1.0.7 (32) — #882 → #916, cộng lời mời đánh
giá (expo-store-review, native module mới nên phải build mới; không nhắc
trong What's New). Expo lên 57.0.28 cùng expo-location/sharing/updates.
`app.json` lên 1.0.8. Không có mặt ở đây: plan-assist/write-blurb (server,
Data Desk), test. Từ bản này VI có localization riêng trên App Store Connect.

### EN

```
• Explore: show only the places you have checked in at, on the list and on the map.
• With Nearest first, every card shows how far away the place is.
• Directions opens a route from where you are, not just a pin.
• Eleven more themes, 19 in all, and your theme now follows your account to any phone.
• Start a plan from the city's community lists, not only your own.
• Plans give one stop for each kind of place you ask for.
• A cleaner place page: highlights on their own line, vibes as chips, the source at the end of the quote.
```

### VI

```
• Khám phá: lọc chỉ những nơi bạn đã check-in, cả ở danh sách lẫn bản đồ.
• Khi xếp "Gần nhất", mỗi thẻ hiện khoảng cách tới địa điểm.
• Nút Chỉ đường mở lộ trình từ chỗ bạn đứng, không chỉ là một ghim.
• Thêm 11 giao diện, tổng cộng 19, và giao diện bạn chọn đi theo tài khoản sang mọi máy.
• Lên kế hoạch từ các list của cộng đồng trong thành phố, không chỉ list của bạn.
• Kế hoạch có đúng một điểm dừng cho mỗi loại địa điểm bạn chọn.
• Trang địa điểm gọn hơn: điểm nổi bật một dòng riêng, không khí dạng chip, nguồn trích dẫn ở cuối đoạn.
```

### JA

```
• 探索：チェックインしたスポットだけを、リストでも地図でも表示できます。
• 「近い順」では各カードにスポットまでの距離を表示。
• 「経路」はピンではなく、現在地からのルートを開きます。
• テーマを11種類追加して全19種類に。選んだテーマはアカウントに保存され、どの端末でも同じに。
• 自分のリストだけでなく、その都市のみんなのリストからもプランを作れます。
• プランは選んだ種類ごとに立ち寄り先を1つずつ提案。
• スポットページを整理：ハイライトは独立した行に、雰囲気はチップで、出典は引用の最後に。
```

## Release notes v1.0.9 (What's New)

Viết từ các PR merge sau build 1.0.8 (33) — #918 → #959. Bản này phải build mới
vì có native module mới (`modules/photo-score`, Apple Vision); EAS Update
không mang được nó. Chấm ảnh chỉ dành cho local guide và editor, trên iOS 18
trở lên. Không có mặt ở đây: write-blurb (server, Data Desk), test.

### EN

```
• Lists describe themselves: a description card, and chips for the kinds of places a list holds. Tap any to narrow the list.
• Plan a trip straight from a list.
• Explore: pick several categories at once. Choose none to see everything.
• Searching: Cancel sits inside the search box.
• The community shelf now shows your own public lists too.
• Local guides on iOS 18 can have the phone score a place's photos out of ten, with the reasons.
```

### VI

```
• List có thẻ mô tả và chip cho các loại địa điểm trong list. Chạm vào chip để lọc.
• Lên kế hoạch ngay từ một list.
• Khám phá: chọn nhiều thể loại cùng lúc. Không chọn gì là xem tất cả.
• Tìm kiếm: nút Huỷ nằm ngay trong ô tìm.
• Kệ list cộng đồng giờ có cả list công khai của bạn.
• Local guide dùng iOS 18 có thể để máy chấm ảnh của địa điểm trên thang 10, kèm lý do.
```

### JA

```
• リストに説明カードと、含まれるスポットの種類のチップが付きました。タップで絞り込めます。
• リストからそのままプランを作れます。
• 探索：カテゴリーを複数同時に選べます。何も選ばなければすべて表示。
• 検索：キャンセルは検索ボックスの中に。
• みんなのリストに、あなたの公開リストも並びます。
• iOS 18のローカルガイドは、スポットの写真を端末で10点満点で採点し、理由も確認できます。
```

## Release notes v1.0.10 (What's New)

Viết từ các PR merge sau build 1.0.9 (35) — #976 → #1117. Build 36 (từ
9baacfc, chỉ tới #1074) đã gắn vào ASC rồi được thay bằng build dựng lại từ
main 82b46ce, để bản này có cả tiếng Trung (#1104–#1116). Không có thay đổi
native: `opencc-js` là devDependency (script `hant` sinh chuỗi phồn thể lúc
viết code), app.json chỉ đổi số version. Không có mặt ở đây: photo labels /
critic / cover review (Data Desk, server), SOLID review (#1076–#1096, chỉ
cấu trúc code), docs, test.

### EN

```
• City Crew now speaks Chinese, in Simplified (简体中文) and Traditional (繁體中文). Choose it in Profile.
• On first launch the app opens in your phone's language, if it speaks it.
• After you sign up, a short guide shows where to search, filter, save a place and find your collections. Replay it or turn it off in Profile.
• Profile photo: pick one of eight Australian animals. New accounts start with one.
• Collection pages: the curator, the number of places and who can see the list sit in the card at the top. Add places or plan a trip from the bar below.
• You can like your own public collection.
• City picker: cities you viewed lately sit on top, the rest A to Z.
• Search: places whose name matches come first, and each row shows its number of reviews.
• Profile: tap a count to open that list.
• The trip date picker follows the app's language.
• Fixed: after signing in, the app carries on with what you started.
```

### VI

```
• City Crew có thêm tiếng Trung: giản thể (简体中文) và phồn thể (繁體中文). Chọn trong Hồ sơ.
• Lần mở đầu tiên, app dùng ngôn ngữ của điện thoại nếu app hỗ trợ.
• Sau khi đăng ký, một hướng dẫn ngắn chỉ chỗ tìm kiếm, lọc, lưu địa điểm và mở bộ sưu tập. Xem lại hoặc tắt trong Hồ sơ.
• Ảnh đại diện: chọn một trong tám con vật Úc. Tài khoản mới có sẵn một con.
• Trang bộ sưu tập: người tạo, số địa điểm và ai được xem nằm trong thẻ đầu trang. Thêm địa điểm hoặc lên kế hoạch từ thanh bên dưới.
• Bạn có thể thích bộ sưu tập công khai của chính mình.
• Chọn thành phố: các thành phố xem gần đây nằm trên cùng, còn lại xếp A–Z.
• Tìm kiếm: địa điểm có tên khớp hiện trước, mỗi dòng có số lượt đánh giá.
• Hồ sơ: chạm vào một con số để mở danh sách đó.
• Lịch chọn ngày của kế hoạch theo ngôn ngữ của app.
• Sửa lỗi: sau khi đăng nhập, app làm tiếp việc bạn đang làm dở.
```

### JA

```
• 中国語に対応しました：簡体字（简体中文）と繁体字（繁體中文）。プロフィールで選べます。
• 初回起動時、対応している言語ならスマホの言語で開きます。
• 登録後、検索・絞り込み・スポットの保存・コレクションの場所を短いガイドで案内します。プロフィールから再表示やオフができます。
• プロフィール写真：オーストラリアの動物8種から選べます。新しいアカウントには最初から1つ設定されます。
• コレクションページ：作成者、スポット数、公開範囲を上部のカードにまとめました。下のバーからスポット追加やプラン作成ができます。
• 自分の公開コレクションにも「いいね」できます。
• 都市の選択：最近見た都市が上に、その他はA–Z順に並びます。
• 検索：名前が一致するスポットが先に表示され、各行にレビュー数も表示されます。
• プロフィール：数字をタップするとその一覧が開きます。
• プランの日付ピッカーはアプリの言語で表示されます。
• 修正：サインイン後、途中だった操作をそのまま続けられます。
```

## Release notes v1.0.11 (What's New)

Viết từ các PR merge sau bản dựng lại 1.0.10 (build 37, main 0e89166) —
#1118, #1120 → #1200. Bản này bắt buộc phải build mới: #1159 nâng Expo SDK 58
(React Native 0.88, gesture-handler 3, `Swipeable` của v2 được vendor vào
`src/components/Swipeable.tsx`), `runtimeVersion` theo `sdkVersion` nên binary
SDK 57 (1.0.10 trở về trước) không nhận EAS Update của main từ lúc #1159 merge;
#1167 vá react-native-maps bằng patch-package (pin ảnh không hiện trên SDK 58).
Cần thử trên máy trước khi nộp: bản đồ và pin, chấm ảnh (Vision), vuốt thẻ,
đăng nhập/đăng xuất, tải ảnh lên, gợi ý bạn bè. Không có mặt ở đây: lỗi pin
bản đồ (#1167, chỉ có trên SDK 58, chưa từng tới người dùng), Data Desk, giới
hạn fetch-place (#1168), Claude Code (#1169), docs, test, và các chỉnh giao
diện nhỏ (thẻ Trips, empty state, nút, tiêu đề).

### EN

```
• Collections can be viewed as a grid, three to a row. Hold a tile to drag it into place.
• Add places to one of your collections straight from Search: tap ⊕ on any place. The bar at the top shows the list and how many places it holds.
• Search looks in every city at once. Pick a city in the row under the box; each shows how many places it found. "sai gon" finds "Saigon".
• Friends suggests people to add and says why, such as liking one of your collections or saving the same places. Tap × to hide a suggestion.
• Collections: filter by city and by kind with the button beside the title.
• Explore and Search: categories sit in one row you can scroll. Filters take one choice at a time.
• Photos upload faster: the phone sends them at the size the app keeps.
• Places only you can see say Pending or In review.
• Pull down on a collection to refresh it.
• Signing out on one device no longer signs you out of the others.
• Places Google lists as permanently closed no longer appear.
• Place names read better in Japanese and Chinese.
• Fixed: the place page could close after you deleted photos.
```

### VI

```
• Xem bộ sưu tập dạng lưới, ba ô một hàng. Giữ một ô để kéo đổi chỗ.
• Thêm địa điểm vào bộ sưu tập ngay từ Tìm kiếm: chạm ⊕ trên địa điểm bất kỳ. Thanh trên cùng ghi tên bộ sưu tập và số địa điểm.
• Tìm kiếm trong mọi thành phố cùng lúc. Chọn thành phố ở hàng dưới ô tìm, mỗi thành phố kèm số kết quả. Gõ "sai gon" cũng ra "Saigon".
• Bạn bè gợi ý người nên kết bạn kèm lý do, ví dụ đã thích bộ sưu tập của bạn hay cùng lưu những chỗ giống bạn. Chạm × để ẩn một gợi ý.
• Bộ sưu tập: lọc theo thành phố và loại địa điểm bằng nút cạnh tiêu đề.
• Khám phá và Tìm kiếm: các loại địa điểm nằm trên một hàng cuộn ngang. Bộ lọc chọn một mục mỗi lần.
• Ảnh tải lên nhanh hơn: điện thoại gửi ảnh đúng kích thước app lưu.
• Địa điểm chỉ bạn thấy được ghi Chờ duyệt hoặc Đang xem lại.
• Kéo xuống trong bộ sưu tập để tải lại.
• Đăng xuất trên một máy không còn đăng xuất các máy khác.
• Địa điểm Google ghi đã đóng cửa vĩnh viễn không còn hiện.
• Tên địa điểm bằng tiếng Nhật và tiếng Trung tự nhiên hơn.
• Sửa lỗi: trang địa điểm có thể bị đóng sau khi xoá ảnh.
```

### JA

```
• コレクションをグリッド表示（1行に3つ）で見られます。タイルを長押しして並べ替えできます。
• 検索から直接コレクションにスポットを追加：スポットの ⊕ をタップ。上部のバーにコレクション名とスポット数を表示します。
• すべての都市をまとめて検索。検索欄の下の列から都市を選べます。都市ごとに見つかった件数を表示します。「sai gon」でも「Saigon」が見つかります。
• 友達タブで、追加したい人を理由付きでおすすめします（あなたのコレクションに「いいね」した、同じスポットを保存している など）。× で非表示にできます。
• コレクション：タイトル横のボタンで都市と種類で絞り込めます。
• 探索と検索：カテゴリーは横にスクロールできる1列に。フィルターは一度に1つずつ選びます。
• 写真のアップロードが速くなりました。アプリが保存するサイズで端末から送ります。
• 自分だけに見えるスポットには「審査待ち」または「再確認中」と表示されます。
• コレクションを下に引いて更新できます。
• ある端末でサインアウトしても、他の端末はサインアウトされなくなりました。
• Googleで閉業と表示されたスポットは表示されなくなりました。
• 日本語・中国語のスポット名がより自然になりました。
• 修正：写真を削除した後にスポットページが閉じることがありました。
```

## Release notes v1.0.12 (What's New)

Viết từ các PR merge sau build 1.0.11 (40, main 6206203) — #1202 → #1232.
1.0.11 đã lên App Store nên train của nó đã đóng; bản này nâng lên 1.0.12.
Binary mới cần vì #1207/#1213/#1217 nâng các bản vá Expo SDK 58 (expo
58.0.21, React Native 0.88.1); `runtimeVersion` vẫn là exposdk:58.0.0 nên OTA
vẫn tới 1.0.11. Cần thử trên máy: bản đồ và pin, nhãn "Mới", Hoạt động, Lưu
bản sao, Thực hiện lại kế hoạch, kéo ô trong lưới trên iOS 26, cuộn Khám phá. Không có mặt ở đây: plan-assist (#1202,
#1203, server), review_pace (#1210, Data Desk), Maestro (#1206), thang nút
(#1211), "chuyến đi" thay "lịch trình" (#1205, chỉ chữ tiếng Việt), tâm Ninh
Bình (#1212, nằm trong dòng kế hoạch), trace (#1219), cache Android
(#1223), độ tương phản (#1229, #1230), docs, test. #1220–#1227 gộp thành
dòng "mượt hơn".

### EN

```
• Collections made in the last seven days wear a "New" badge.
• Activity is now a log of you and other people: besides likes and copies of your collections, it shows collections you liked or saved a copy of, and new friendships.
• Save a copy of someone's collection from the corner of its card.
• Explore puts proven favorites first: a perfect score needs many reviews behind it, and a chain's branches no longer crowd the top.
• Plans: Regenerate suggests places other than the ones you just saw. A plan for a city you're not in starts at its center.
• Explore shows the date and weather of the city you're looking at.
• Profile: "Hometown" is now "City".
• Explore, Search and collections open faster and scroll and type more smoothly.
• Fixed: on iOS 26, dragging a tile to the right in a collection's grid could take you back a screen.
```

### VI

```
• Bộ sưu tập tạo trong bảy ngày gần đây có nhãn "Mới".
• Hoạt động giờ là nhật ký giữa bạn và mọi người: ngoài lượt thích và sao chép bộ sưu tập của bạn, còn có bộ sưu tập bạn đã thích hay lưu bản sao, và những người vừa thành bạn bè.
• Lưu bản sao bộ sưu tập của người khác ngay ở góc thẻ.
• Khám phá xếp những chỗ đã được nhiều người kiểm chứng lên trước: điểm tuyệt đối phải có nhiều đánh giá, và các chi nhánh cùng chuỗi không còn chiếm hết đầu danh sách.
• Kế hoạch: Thực hiện lại gợi ý những chỗ khác với lần vừa xem. Lên kế hoạch cho thành phố bạn không ở thì bắt đầu từ trung tâm.
• Khám phá hiện ngày và thời tiết của thành phố bạn đang xem.
• Hồ sơ: "Quê quán" đổi thành "Thành phố".
• Khám phá, Tìm kiếm và bộ sưu tập mở nhanh hơn, cuộn và gõ mượt hơn.
• Sửa lỗi: trên iOS 26, kéo một ô sang phải trong lưới bộ sưu tập có thể bị quay lại màn trước.
```

### JA

```
• 作成から7日以内のコレクションに「新着」バッジが付きます。
• アクティビティが、あなたと他の人とのやりとりの記録になりました。あなたのコレクションへの「いいね」やコピーに加え、あなたが「いいね」やコピーをしたコレクション、新しくつながった友達も表示します。
• 他の人のコレクションは、カードの角から「コピーを保存」できます。
• 探索では実績のあるスポットが先に並びます。満点の評価には十分なレビュー数が必要になり、同じチェーンの店舗が上位を占めなくなりました。
• プラン：「作り直す」で、直前に表示されたのとは別のスポットを提案します。今いない都市のプランは、その都市の中心から始まります。
• 探索に、表示中の都市の日付と天気が出ます。
• プロフィール：「出身地」は「都市」になりました。
• 探索・検索・コレクションの表示が速くなり、スクロールと入力がよりスムーズに。
• 修正：iOS 26で、コレクションのグリッドでタイルを右にドラッグすると前の画面に戻ることがありました。
```

## Release notes v1.0.13 (What's New)

Viết từ các PR merge sau build 1.0.12 (42, main 0e13d99) — #1234 → #1238.
1.0.12 đã được duyệt nên train của nó đã đóng; bản này nâng lên 1.0.13. Lý do
chính của bản này là bộ 7 ảnh App Store mới (cùng 7 tiêu đề như bộ 1.0.5,
ảnh chụp màn hình bên trong chụp lại trên app hiện tại), đã upload sẵn vào
bản nháp 1.0.13 trên App Store Connect: ảnh là metadata theo version, nên muốn
ảnh lên trang chính thì phải nộp một version mới kèm build. Binary mới cũng
mang các bản vá Expo SDK 58 (#1234: expo 58.0.22, expo-updates 58.0.20,
react-native-screens 4.30.1); `runtimeVersion` vẫn là exposdk:58.0.0. Cần thử
trên máy: Bộ sưu tập (dòng dưới tiêu đề, thẻ có ghim và số), ô thêm địa điểm
trong lưới. Không có mặt ở đây: #1235 (hình vẽ bản đồ trên ô thêm địa điểm, đã
bỏ ở #1238), docs, test.

### EN

```
• Collections: the line under the title now says what each tab holds. Search or filter, and it shows the count instead.
• Collection cards show how many places they hold next to the pin.
• In your own collection's grid, the first tile shows how many places it holds. Tap it to add one.
```

### VI

```
• Bộ sưu tập: dòng dưới tiêu đề cho biết mỗi tab chứa gì. Khi tìm hoặc lọc, dòng này hiện số kết quả.
• Thẻ bộ sưu tập hiện số địa điểm ngay cạnh biểu tượng ghim.
• Trong lưới bộ sưu tập của bạn, ô đầu tiên cho biết có bao nhiêu địa điểm. Chạm vào để thêm.
```

### JA

```
• コレクション：タイトル下の一文で各タブの内容を案内します。検索や絞り込みをすると件数を表示します。
• コレクションのカードに、ピンと一緒にスポット数を表示します。
• 自分のコレクションのグリッドでは、最初のタイルにスポット数を表示。タップして追加できます。
```

## Release notes v1.0.14 (What's New)

Viết từ các PR merge sau build 1.0.13 (43, main 1772f47) — #1240 → #1278.
1.0.13 đã được duyệt nên train của nó đã đóng; app.json đã nâng lên 1.0.14
ở #1252. Binary mới mang các bản vá Expo SDK 58 (#1251: expo 58.0.23,
expo-constants 58.0.15, expo-notifications 58.1.8, expo-sharing 58.0.22,
expo-updates 58.0.21, react-native-safe-area-context 5.11.1);
`runtimeVersion` vẫn là exposdk:58.0.0. Build TestFlight `preview` làm ngày
4/11 KHÔNG được nộp: nó bật chẩn đoán và thiếu #1253 trở đi — bản nộp là build
`production` mới từ tag v1.0.14. Cần thử trên máy: tab Cộng đồng (Mosaic, thanh
thành phố ghim dưới tab — #1267 từng làm treo app qua OTA, đã sửa ở #1268/#1272),
tìm trong Bộ sưu tập, thẻ địa điểm, Tìm kiếm › Duyệt theo. Không có mặt ở đây:
chính sách RLS lời mời kết bạn / chuyến đi (#1256, server), Maestro (#1271,
#1276), các chỉnh cỡ nút và kính (#1243, #1253, #1255), docs, test.

### EN

```
• Community collections in a new photo layout, grouped by city. The city you're scrolling stays pinned under the tabs; tap it to jump to another.
• Collections: one search for words and kinds. Type a city's full name to see its collections.
• Place cards lose the frame: the photo, then the name, area and kind beneath it.
• Search: browse all nine categories at a glance.
• Long collection descriptions stop at five lines, with "Read more".
• Only private collections are marked, with a padlock.
• A new cover photo shows everywhere at once, including Search, Community, trips and check-ins.
• A lighter tab bar and search box.
```

### VI

```
• Bộ sưu tập Cộng đồng có giao diện ảnh mới, xếp theo thành phố. Thành phố bạn đang xem được ghim dưới tab; chạm vào để chuyển sang thành phố khác.
• Bộ sưu tập: một ô tìm cho cả chữ lẫn loại địa điểm. Gõ đủ tên một thành phố để xem bộ sưu tập ở đó.
• Thẻ địa điểm bỏ khung: ảnh ở trên, tên, khu vực và loại ngay bên dưới.
• Tìm kiếm: thấy cả chín loại địa điểm trong một lần nhìn ở mục Duyệt theo.
• Mô tả bộ sưu tập dài dừng ở năm dòng, kèm "Đọc thêm".
• Chỉ bộ sưu tập riêng tư mới có dấu, là một ổ khoá.
• Ảnh bìa mới hiện ngay ở mọi nơi, kể cả Tìm kiếm, Cộng đồng, chuyến đi và check-in.
• Thanh tab và ô tìm kiếm nhẹ hơn.
```

### JA

```
• 「みんなの」コレクションが写真中心の新しいレイアウトに。都市ごとにまとまり、見ている都市はタブの下に固定表示。タップで他の都市へ移動できます。
• コレクション：キーワードと種類をひとつの検索で。都市名を最後まで入力すると、その都市のコレクションを表示します。
• スポットカードの枠をなくしました。写真の下に名前・エリア・種類を表示します。
• 検索：9つのカテゴリーをひと目で見渡せます。
• 長いコレクションの説明は5行で区切り、「続きを読む」を表示します。
• 非公開のコレクションだけに鍵マークを付けます。
• 新しいカバー写真が、検索・みんなの・プラン・チェックインにもすぐ反映されます。
• タブバーと検索欄がすっきりしました。
```

## Release notes v1.0.15 (What's New)

Viết từ các PR merge sau tag v1.0.14 (809b92b, #1279): #1280 → #1289.
1.0.14 đã được duyệt nên train của nó đã đóng; app.json đã nâng lên 1.0.15
ở #1289. Binary mới mang 12 bản vá Expo SDK 58 của #1288 (expo 58.0.24,
expo-updates 58.0.22, expo-notifications 58.1.9, expo-location 58.0.21…);
`runtimeVersion` vẫn là exposdk:58.0.0, nên mọi thay đổi JS dưới đây đã tới
máy 1.0.14 qua EAS Update — bản này đưa phần native của các bản vá lên cho
khớp. Cần thử trên máy: thanh trượt giờ trong Sắp xếp & lọc (kéo trong sheet,
máy nhỏ thì phần câu hỏi cuộn được), nhãn "Mới" trên Mosaic, theme Xanh xám
trên một máy cài mới. Không có mặt ở đây: #1283 (bản trung gian của luật lọc,
thay hẳn bởi #1284), #1285 (dữ liệu, server), phần CI của #1288, docs, test.

### EN

```
• Filter places by opening hours with a new slider: open at 9, open until 11 pm, or open the whole way between two times. "Open now" puts both handles on the current time.
• New community collections are marked "New" in the photo layout too.
• Collections: a short line under the title again, saying what each tab holds.
• New installs start in the Slate theme.
```

### VI

```
• Lọc địa điểm theo giờ mở cửa bằng thanh trượt mới: mở lúc 9 giờ, mở đến 23 giờ, hoặc mở suốt giữa hai mốc giờ. "Đang mở cửa" đặt cả hai đầu trượt vào giờ hiện tại.
• Bộ sưu tập mới của cộng đồng có nhãn "Mới" cả ở giao diện ảnh.
• Bộ sưu tập: có lại dòng giới thiệu ngắn dưới tiêu đề cho mỗi tab.
• Cài đặt mới bắt đầu với giao diện Xanh xám.
```

### JA

```
• 営業時間で絞り込める新しいスライダー：9時に営業中、23時まで営業、2つの時刻の間ずっと営業、から選べます。「営業中」を選ぶと両方のつまみが現在時刻に移動します。
• 「みんなの」の新しいコレクションに、写真レイアウトでも「新着」マークを表示します。
• コレクション：タイトルの下に、各タブの内容を伝える一文が戻りました。
• 新規インストールはスレートのテーマで始まります。
```

## Release notes v1.0.16 (What's New)

Viết từ các PR merge sau tag v1.0.15: #1290 → #1349. 1.0.15 đã được duyệt nên
train của nó đã đóng; app.json nâng lên 1.0.16 ở PR này. Không có native mới:
expo 58.0.25 và expo-location 58.0.22 là bản vá; `lucide-react-native` vẽ qua
`react-native-svg` đã có trong binary. `runtimeVersion` vẫn là exposdk:58.0.0,
nên mọi thay đổi dưới đây đã tới máy 1.0.x qua EAS Update — bản này đưa bản vá
Expo lên binary và để người cài mới có ngay code mới. Năm migration
(collection_shares, likes_kept_off_public, activity_rows_carry_face,
collection_stats, collection_use_counts) đã có trên production trước khi
nộp. Không nhắc ở đây: chỉnh khoảng cách, cỡ chữ, màu (#1291–#1312,
#1316–#1344 phần giao diện), docs, test.

### EN

```
• Share a private collection with chosen friends. "Who can see your list?" now has Public, Friends and Private. Lists friends share with you appear under "Shared with you".
• See who liked and copied your collection, with Statistics: views, likes, copies and trips, all time and for the last 7 days.
• Likes stay on a collection when it goes private.
• A plan started from a collection now uses places from that collection.
• Community collections are ordered by more than likes: how often they are used, how complete they are, and how new.
• New icons, a simpler place page, and pull to refresh on more screens.
```

### VI

```
• Chia sẻ bộ sưu tập riêng tư với những bạn bè bạn chọn. "Những ai xem được bộ sưu tập của bạn?" giờ có Công khai, Bạn bè và Riêng tư. Bộ sưu tập bạn bè chia sẻ nằm ở mục "Được chia sẻ với bạn".
• Xem ai đã thích và sao chép bộ sưu tập của bạn, kèm Thống kê: lượt xem, lượt thích, bản sao và chuyến đi, tổng cộng và trong 7 ngày qua.
• Lượt thích được giữ lại khi bộ sưu tập chuyển sang riêng tư.
• Kế hoạch bắt đầu từ một bộ sưu tập giờ lấy địa điểm từ chính bộ sưu tập đó.
• Bộ sưu tập cộng đồng được xếp không chỉ theo lượt thích, mà còn theo mức được dùng, độ đầy đủ và độ mới.
• Biểu tượng mới, trang địa điểm gọn hơn, và kéo xuống để tải lại ở nhiều màn hình hơn.
```

### JA

```
• 非公開のコレクションを、選んだ友だちと共有できます。「あなたのリストを見られるのは？」に公開・友だち・非公開の3つを用意しました。友だちから共有されたリストは「あなたと共有」に表示されます。
• コレクションに「いいね」やコピーをした人を確認できます。統計では閲覧数・いいね・コピー・旅程を、累計と過去7日間で表示します。
• コレクションを非公開にしても「いいね」は残ります。
• コレクションから始めたプランは、そのコレクションのスポットを使います。
• 「みんなの」のコレクションは、いいねの数だけでなく、使われた回数・内容の充実度・新しさでも並びます。
• 新しいアイコン、すっきりしたスポットページ、より多くの画面で引っ張って更新。
```

## Release notes v1.0.17 (What's New)

Viết từ các PR merge sau tag v1.0.16 (cafd321, #1351): #1352 → #1399.
1.0.16 đã được duyệt nên train của nó đã đóng; app.json nâng lên 1.0.17 ở PR
này. Không có native mới: thay đổi duy nhất ở package.json là
`@react-navigation/core` trong devDependencies (cho test). `runtimeVersion`
vẫn là exposdk:58.0.0, nên mọi thay đổi dưới đây đã tới máy 1.0.x qua EAS
Update. Năm migration (list_activity_for_readers, own_like_counted, in_common,
in_common_recent_first, role_of) đã có trên production trước khi nộp. Không
nhắc ở đây: "In common" và nút kết bạn trên header (#1372–#1374, #1389, đang
ẩn), nút Nhắn tin mờ "Sắp có" (#1386), lint, test, tách file (#1352–#1358),
chỉnh cỡ chữ và khoảng cách.

### EN

```
• Tap a person's face or handle to open their page: their bio, role badge and public collections. Add friend, Block and Report are there too.
• Anyone who can open a collection can now see who liked and copied it, and its Statistics.
• Write a short bio, up to 160 characters, under About me on your Profile.
• Your Profile counts Collections, Check-ins, Friends and Trips. The level and role badges explain themselves when tapped.
• Collection form: who can see the list in one line, and the current cover first. A list's categories now follow its places.
• Community collections on Explore show up faster after launch.
```

### VI

```
• Chạm vào ảnh đại diện hoặc tên người dùng để mở trang của người đó: phần giới thiệu, huy hiệu vai trò và các bộ sưu tập công khai. Kết bạn, Chặn và Báo cáo cũng nằm ở đó.
• Ai mở được một bộ sưu tập giờ cũng xem được ai đã thích, ai đã sao chép, và phần Thống kê của bộ sưu tập đó.
• Viết đôi dòng về bạn, tối đa 160 ký tự, ở mục Về tôi trong Hồ sơ.
• Hồ sơ đếm Bộ sưu tập, Check-in, Bạn bè và Chuyến đi. Chạm vào huy hiệu cấp độ hay vai trò để xem ý nghĩa.
• Trang sửa bộ sưu tập: ai xem được hiện trong một dòng, ảnh bìa đang dùng đứng đầu. Loại của bộ sưu tập giờ lấy theo các địa điểm trong đó.
• Bộ sưu tập cộng đồng ở Khám phá hiện nhanh hơn khi mở app.
```

### JA

```
• アイコンやユーザー名をタップすると、その人のページが開きます。自己紹介、役割バッジ、公開中のコレクションを表示し、友達に追加・ブロック・報告もここからできます。
• コレクションを開ける人なら誰でも、いいねやコピーをした人と統計を見られるようになりました。
• プロフィールの「自己紹介」に、160文字までのひとことを書けます。
• プロフィールにはコレクション・チェックイン・友達・旅程の数を表示します。レベルと役割のバッジはタップすると説明が出ます。
• コレクションの編集画面：公開範囲を1行で表示し、今のカバー写真を先頭に並べます。カテゴリーはスポットから自動で決まります。
• 探索の「みんなの」コレクションが、起動後すぐに表示されます。
```

## Release notes v1.0.18 (What's New)

Viết từ các PR merge sau tag v1.0.17 (9d61e19, #1400): #1401 → #1525.
1.0.17 đã được duyệt nên app.json nâng lên 1.0.18 ở PR này. Binary mới
mang bản vá Expo (expo 58.0.26, expo-file-system 58.0.14); bỏ
`lucide-react-native` (icon về lại Ionicons, #1439). `runtimeVersion` vẫn là
exposdk:58.0.0, nên mọi thay đổi JS dưới đây đã tới máy 1.0.10 trở lên qua
EAS Update. Bản này là bản nộp của bước C10 (`docs/comments-plan.md`): cờ
`comments` đã bật cho mọi người, `banned_words` có 46 từ, Data Desk đã gỡ
thử một bình luận — dán đoạn COMMENTS của `docs/store/review-notes.md` vào
ghi chú App Review. Mười bốn migration (comments, comment_*, tab_traces,
lists_born_public, collection_copy_counts, report_handler…) đã có trên
production. Không nhắc ở đây: Maestro, test, chỉnh icon, cỡ chữ, khoảng cách.

### EN

```
• Comments on public collections: reply, tag friends and places with @, and like a comment. The owner can delete comments on their list or turn them off, and any comment can be reported.
• The last tab is now your own page, with your collections and what you've done. Account is a tap away from it.
• Badges for the first things you do, like saving your first place or making a collection public.
• One bell for what's new: likes, copies, comments, friend requests and trip invitations.
• Trips are split into Invitations, Upcoming and Past.
• When you make a collection, choose who sees it: Public, Friends or Private. Public is selected first.
• Collections show how many people copied them, and you can search a person's page by list or place.
```

### VI

```
• Bình luận trên bộ sưu tập công khai: trả lời, gắn bạn bè và địa điểm bằng @, và thả tim cho bình luận. Chủ bộ sưu tập có thể xoá bình luận hoặc tắt bình luận, và ai cũng có thể báo cáo một bình luận.
• Tab cuối giờ là trang của chính bạn, với các bộ sưu tập và hoạt động của bạn. Tài khoản nằm ngay dưới trang đó.
• Huy hiệu cho những việc đầu tiên bạn làm, như lưu địa điểm đầu tiên hay công khai một bộ sưu tập.
• Một chiếc chuông cho mọi tin mới: lượt thích, bản sao, bình luận, lời mời kết bạn và lời mời chuyến đi.
• Chuyến đi chia thành Lời mời, Sắp tới và Đã qua.
• Khi tạo bộ sưu tập, bạn chọn ai được xem: Công khai, Bạn bè hoặc Riêng tư. Công khai được chọn sẵn.
• Bộ sưu tập hiện số người đã sao chép, và bạn có thể tìm trong trang của một người theo bộ sưu tập hoặc địa điểm.
```

### JA

```
• 公開コレクションにコメントできます。返信、@で友達やスポットのタグ付け、コメントへのいいねもできます。オーナーはコメントの削除やコメントのオフができ、どのコメントも報告できます。
• 最後のタブは自分のページになりました。自分のコレクションと活動を表示し、アカウントはそこからすぐ開けます。
• はじめてのスポット保存やコレクションの公開など、最初の行動でバッジがもらえます。
• いいね、コピー、コメント、友達リクエスト、旅程への招待を、ひとつのベルでお知らせします。
• 旅程は「招待」「これから」「これまで」に分かれました。
• コレクションを作るときに公開範囲（公開・友だち・非公開）を選べます。最初は「公開」が選ばれています。
• コレクションにコピーした人数を表示します。人のページをリストやスポットで検索できます。
```

## Release notes v1.0.19 (What's New)

Viết từ các PR merge sau tag v1.0.18 (6d83a4e, #1527): #1528 → #1563.
1.0.18 đã được duyệt nên app.json nâng lên 1.0.19 ở PR này. Không đổi
package.json: không có native mới, mọi thay đổi dưới đây đã tới máy 1.0.10
trở lên qua EAS Update. Hai migration (profile_wall, reports_queue_wall) đã có
trên production. Ảnh bìa tự tải lên (Wall W3) là nội dung người dùng mới, nên
ghi chú App Review thêm một câu vào đoạn USER-GENERATED CONTENT (xem
`review-notes.md`). Không nhắc ở đây: test, Edge Functions, chỉnh khoảng cách.

### EN

```
• Choose the cover of your page: a city, one of your public collections, or a photo of your own.
• A collection's cover now heads its card. On your own list, tap the camera to pick another photo from its places.
• Trip reminders: a short explanation before your phone asks, and a switch for them in Account.
• Share a new collection with friends right from the form.
• Turn comments on or off from your collection's ⋯ menu.
• Trip invitations show who is still waiting and who has said yes.
```

### VI

```
• Chọn ảnh bìa cho trang của bạn: một thành phố, một bộ sưu tập công khai của bạn, hoặc ảnh của chính bạn.
• Ảnh bìa bộ sưu tập giờ nằm ở đầu thẻ. Với bộ sưu tập của bạn, chạm vào biểu tượng máy ảnh để chọn ảnh khác từ các địa điểm trong đó.
• Nhắc chuyến đi: có lời giải thích ngắn trước khi điện thoại hỏi quyền, và công tắc bật tắt trong Tài khoản.
• Chia sẻ bộ sưu tập mới với bạn bè ngay trong lúc tạo.
• Bật hoặc tắt bình luận từ menu ⋯ của bộ sưu tập.
• Lời mời chuyến đi cho biết ai còn đang chờ và ai đã đồng ý.
```

### JA

```
• 自分のページのカバーを選べます：都市、公開中の自分のコレクション、または自分の写真。
• コレクションのカバーがカードの一番上に表示されます。自分のリストではカメラをタップして、スポットの写真から選び直せます。
• 旅程のリマインダー：スマホが許可を求める前に短い説明を表示し、アカウントにオン・オフのスイッチを追加しました。
• 新しいコレクションを、作成画面からそのまま友だちと共有できます。
• コレクションの ⋯ メニューからコメントのオン・オフを切り替えられます。
• 旅程の招待で、返事待ちの人と参加する人が分かります。
```

## Release notes v1.0.20 (What's New)

Viết từ các PR merge sau tag v1.0.19 (b7cbf95, #1564): #1565 → #1717.
1.0.19 đã được duyệt nên app.json nâng lên 1.0.20. Binary mang Expo 58.1.0 và
sáu bản vá module (#1663); `runtimeVersion` vẫn là exposdk:58.0.0. Ba cờ
`place_checkin`, `checkin_photos`, `checkin_public` đã bật cho mọi người trước
khi nộp, nên đoạn CHECK-IN của ghi chú App Review được viết lại (ghi chú, ảnh,
ai xem, báo cáo, desk ẩn). Ghi chú check-in chưa qua `banned_words` như bình
luận — chủ dự án chấp nhận rủi ro guideline 1.2 cho lần nộp này (30/11/2026).
Bộ ảnh App Store mới: `design/appstore/2026-11-30-refresh/marketing-v2/final/`,
chụp từ 67802d84 (= tag này trừ commit nâng version). Không nhắc ở đây: tách
file dưới trần (F1–F9), CI migration, test, docs.

### EN

```
• Check-ins can carry a short note and up to three photos. Choose who sees each visit: only you, friends, or everyone.
• Place pages show guests' reviews: public check-ins with notes and photos.
• Explore has a new Featured check-ins shelf with this week's public visits.
• A new map: swipe between nearby places, clearer clusters, and a place card with hours, address and directions.
• A redesigned place page: a full-width photo, Check in, Directions and Save together, and the list you came from at the foot.
• Your face is on the last tab, and your page has a new cover and counts.
• Report a check-in or any of its photos from its ⋯ menu.
```

### VI

```
• Check-in giờ có thể kèm một ghi chú ngắn và tối đa ba ảnh. Bạn chọn ai được xem mỗi lần ghé: chỉ mình tôi, bạn bè hoặc công khai.
• Trang địa điểm có mục Đánh giá từ khách: các check-in công khai kèm ghi chú và ảnh.
• Khám phá có thêm mục Hoạt động nổi bật với các lần ghé công khai trong tuần.
• Bản đồ mới: vuốt qua các địa điểm gần nhau, cụm điểm rõ hơn, và thẻ địa điểm có giờ mở cửa, địa chỉ và chỉ đường.
• Trang địa điểm được làm lại: ảnh tràn màn hình, Check-in, Chỉ đường và Lưu nằm cùng một chỗ, và danh sách bạn vừa mở ở cuối trang.
• Ảnh đại diện của bạn nằm ở tab cuối, và trang của bạn có ảnh bìa và các con số mới.
• Báo cáo một check-in hoặc từng ảnh của nó từ menu ⋯.
```

### JA

```
• チェックインに短いメモと最大3枚の写真を付けられます。公開範囲は訪問ごとに「自分のみ」「友達」「公開」から選べます。
• スポットのページに、メモや写真付きの公開チェックイン（ゲストのレビュー）を表示します。
• 探索に、今週の公開チェックインを集めた「注目のチェックイン」を追加しました。
• 新しいマップ：近くのスポットをスワイプで切り替え、クラスターが見やすくなり、営業時間・住所・経路付きのカードを表示します。
• スポットのページを刷新：全幅の写真、チェックイン・経路・保存をひとまとめに、開いたリストのスポットを下部に表示します。
• 最後のタブに自分のアイコンを表示し、自分のページのカバーと数字が新しくなりました。
• チェックインや写真は ⋯ メニューから報告できます。
```

## Release notes v1.0.21 (What's New)

Viết từ các PR merge sau tag v1.0.20 (638f3d4, #1719): #1720 → #1747. Build
52 được chạy tay từ main (2eb2a56, run #37), không có tag `v1.0.21` — gắn tag
ở commit đó để còn dấu. Binary này **có native mới**: `react-native-webview`
(trình phát TikTok trong app, #1746) và `expo-video` (chưa dùng); máy cũ vẫn
mở video ra ngoài app như trước. Cờ `checkin_video` và `profile_create` đã
bật cho mọi người, nên ghi chú App Review thêm: video TikTok trong ghi chú,
thêm địa điểm khi check-in (chờ desk duyệt), vị trí dùng cho danh sách gần
bạn của bộ chọn check-in. Để còn dưới 4000 ký tự (3988), đoạn AI, MAPS và câu
lịch sử check-in được rút gọn.

### EN

```
• Paste a TikTok link into a check-in's note and it shows as a video that plays right in the app.
• Check in from your own page: pick from places near you, search by name, or add a place that isn't in the app yet.
• Plan a trip from your lists: they now sit in a strip of covers, with See all to search every list in the city.
• Your Check-ins list shows who can see each visit.
• A copied collection keeps the cover its owner chose.
• Easier-to-read buttons and counts in the Teal and Cosmic themes.
```

### VI

```
• Dán link TikTok vào ghi chú check-in, video sẽ hiện ra và phát ngay trong app.
• Check-in ngay từ trang của bạn: chọn từ các địa điểm gần bạn, tìm theo tên, hoặc thêm địa điểm chưa có trong app.
• Lên kế hoạch từ các bộ sưu tập: giờ hiện thành một dải ảnh bìa, kèm “Xem tất cả” để tìm mọi bộ sưu tập trong thành phố.
• Danh sách check-in của bạn cho biết ai được xem mỗi lần ghé.
• Bộ sưu tập sao chép giữ nguyên ảnh bìa mà chủ bộ sưu tập đã chọn.
• Nút và con số dễ đọc hơn ở giao diện Xanh cổ vịt và Vũ trụ.
```

### JA

```
• チェックインのメモにTikTokのリンクを貼ると、動画として表示され、アプリ内で再生できます。
• 自分のページからチェックイン：近くのスポットから選ぶ、名前で探す、アプリにないスポットを追加する、ができます。
• リストから旅程を作成：リストはカバー写真の横並びになり、「すべて見る」で都市のリストを検索できます。
• チェックイン一覧に、各訪問の公開範囲を表示します。
• コピーしたコレクションは、元のオーナーが選んだカバーを引き継ぎます。
• ティールとコズミックのテーマで、ボタンと数字が読みやすくなりました。
```

## Release notes v1.0.22 (What's New)

Viết từ các PR merge sau tag v1.0.21 (2eb2a56, #1747): #1749 → #1770.
1.0.21 đã được duyệt nên app.json nâng lên 1.0.22. Không đổi package.json:
không có native mới, mọi thay đổi dưới đây đã tới máy 1.0.21 qua EAS Update.
Hai migration (video_previews, video_preview_misses) đã có trên production.
Microlink (lấy ảnh bìa video, phía server) đã có trong chính sách quyền riêng
tư (#1751). Ghi chú App Review đổi một câu: link TikTok hiện thành ảnh bìa.

### EN

```
• TikTok videos and slideshows in a check-in's note show their cover on the card, and the player says why when a video can't play.
• Walk through a list from a place's page: the arrow in the top bar opens the list's next place.
• Page dots on every photo carousel.
• "Near me" sits beside the city search, and the city you're in is marked "You are here".
• Check-in cards show two lines of the note.
```

### VI

```
• Video và slideshow TikTok trong ghi chú check-in hiện ảnh bìa ngay trên thẻ, và trình phát cho biết lý do khi video không phát được.
• Đi qua cả bộ sưu tập ngay từ trang địa điểm: mũi tên trên thanh tiêu đề mở địa điểm tiếp theo.
• Có chấm chỉ trang trên mọi dải ảnh.
• Nút “Gần tôi” nằm cạnh ô tìm thành phố, và thành phố bạn đang ở được ghi “Bạn đang ở đây”.
• Thẻ check-in hiện hai dòng ghi chú.
```

### JA

```
• チェックインのメモ内のTikTok動画やスライドショーは、カードにカバー画像を表示します。再生できないときは理由を表示します。
• スポットのページから、上部バーの矢印でリストの次のスポットへ進めます。
• すべての写真カルーセルにページドットを表示します。
• 「現在地」ボタンが都市の検索欄の横に移り、今いる都市にはその旨を表示します。
• チェックインのカードにメモを2行表示します。
```

## Release notes v1.0.23 (What's New)

Viết từ các PR merge sau tag v1.0.22 (8645a2d, #1771): #1772 → #1814.
1.0.22 đã được duyệt nên app.json nâng lên 1.0.23. Binary mang react-native
0.88.2, react-native-screens 4.31, Expo 58.1.3 và vài bản vá module; nút chụp
ảnh trong bộ check-in (#1772) chỉ hiện từ build có chuỗi quyền camera mới, nên
bản này cần binary. Cờ `map_sheet` đã bật cho mọi người. Bốn migration
(owner_likes_own_list, place_glance, checkin_photo_order,
checkin_photo_desk_removal) đã có trên production. Ghi chú App Review giữ
nguyên (3993 ký tự).

### EN

```
• See a collection's places on a map, narrowed by its kinds and Explore's quick filters.
• Arrange & remove places from your collection's ⋯ menu: hold and drag to reorder, or tap ✕ to take one out.
• Take a photo for a check-in right from the sheet.
• Put a check-in's photos in order, or remove one, from the place page.
• On the map, pull a place's card up into a sheet with more about it.
• Recent searches as chips, with Edit to remove one or all.
• A collection's Activity shows its four figures on the page, and you can like your own list.
```

### VI

```
• Xem các địa điểm của bộ sưu tập trên bản đồ, lọc theo loại và các bộ lọc nhanh của Khám phá.
• Sắp xếp & gỡ địa điểm từ menu ⋯ của bộ sưu tập: giữ và kéo để đổi thứ tự, hoặc chạm ✕ để gỡ.
• Chụp ảnh cho check-in ngay trong bảng check-in.
• Sắp xếp thứ tự ảnh của một check-in, hoặc gỡ một ảnh, ngay trên trang địa điểm.
• Trên bản đồ, kéo thẻ địa điểm lên thành một bảng với nhiều thông tin hơn.
• Tìm kiếm gần đây hiện thành các nhãn, kèm Sửa để xoá một hoặc tất cả.
• Mục Hoạt động của bộ sưu tập hiện bốn con số ngay trên trang, và bạn có thể thích bộ sưu tập của chính mình.
```

### JA

```
• コレクションのスポットを地図で表示し、カテゴリーや探索のクイックフィルターで絞り込めます。
• コレクションの ⋯ メニューの「並べ替えと削除」から、長押しでドラッグして並べ替え、✕ で削除できます。
• チェックインの画面から、そのまま写真を撮れます。
• スポットのページで、チェックインの写真の順番を変えたり、1枚を削除したりできます。
• 地図でスポットのカードを引き上げると、詳しい情報のシートになります。
• 最近の検索をチップで表示し、「編集」で1つまたはすべて削除できます。
• コレクションのアクティビティに4つの数字を表示し、自分のリストにもいいねできます。
```

## Phạm vi phủ — kiểm lại trước mỗi lần nộp

Description và release notes nói về số thành phố, nên chúng là metadata có thể
sai theo thời gian (Apple guideline 2.3 — Accurate Metadata). Tính đến
2026-11-07, database production có **11 thành phố active / 1.368 địa điểm đã
duyệt**:

| Thành phố | Địa điểm đã publish |
|---|---|
| TP. Hồ Chí Minh | 502 |
| Hà Nội | 446 |
| Đà Lạt | 108 |
| Đà Nẵng | 90 |
| Melbourne | 83 |
| Huế | 66 |
| Hội An | 29 |
| Vũng Tàu | 26 |
| Hải Phòng | 11 |
| Ninh Bình | 5 |
| Buôn Ma Thuột | 2 — **chưa có trong Description** |

Từ 1.0.11 câu mở đầu Description kể tên các thành phố, không đếm số ("seven
cities" đã sai từ khi Hội An, Hải Phòng, Ninh Bình bật lên). Thêm hay tắt một
thành phố thì sửa câu đó — cả ba bản — cùng lúc.

Câu kiểm tra lại:
`select c.id, c.is_active, count(p.*) filter (where p.is_published and p.review_status='approved') from cities c left join places p on p.city_id = c.id group by 1,2 order by 3 desc;`

## Screenshots — bộ 1.0.5

Bộ "City Crew English story v3" (3/10): 7 ảnh bìa — nền cam, khung máy, mèo
màu nước, chữ tiếng Anh — dựng bằng công cụ tạo ảnh quanh ảnh chụp thật của
build hiện tại (tab Explore / Places của #778–#780). Dùng cho mọi ngôn ngữ;
chưa bật localization VI/JA. Bản gốc 852×1846 không lọt ô 6.9" — đã phóng
lên 1290×2796; bản upload nằm ở `Desktop/Store/City-Crew-Story-English-v3/
appstore-1290x2796/`. Ảnh 03 sửa một lỗi của công cụ tạo ảnh: "Fìnd" → "Find".

| # | Headline | Màn |
|---|---|---|
| 1 | Find your next favorite place. | Explore, Sài Gòn |
| 2 | Find a place that feels like you. | Places — list |
| 3 | Find a good spot close by. | Places — map |
| 4 | Get to know a place before you go. | Place detail (Heim) |
| 5 | Your favorite places, your kind of list. | Collections |
| 6 | Make plans for good company. | Plan a trip |
| 7 | A few ways to go. The choice is yours. | Trip options |

Kiểm trước khi dùng lại một bộ ảnh tạo bằng công cụ: chữ trên nền (dấu lạ như
"Fìnd"), tên tab khớp `App.tsx`, và màn trong máy là ảnh chụp thật — guideline
2.3.3 cho phép trang trí khung, không cho phép vẽ một UI app không có.

## Screenshots — bộ 1.0.4

Bộ 7 ảnh của 1.0.3 chụp ngày 19/09 trên build 20, trước khi Place detail
(#589–#607), city sheet (#587), pin ảnh (#604) và màn Sketch (#658–#676)
đổi. Ảnh phải phản ánh app hiện tại (guideline 2.3.3), nên bộ mới chụp
26/09 trên build 1.0.4 (TestFlight preview), iPhone Pro Max 1290×2796 — ASC
nhận cho ô 6.9" và tự scale cho các cỡ nhỏ hơn. Thứ tự đi theo đường người
dùng đi trong app:

| # | Màn | Có gì trong ảnh |
|---|---|---|
| 1 | Explore | hero Sài Gòn, "From the community", nút Open Map |
| 2 | Explore — list | filter Focus, card có sash "Opens 08:00", thanh "Not finding it? / Add" |
| 3 | Explore — map | pin theo màu loại, cụm số, bản đồ Google |
| 4 | Place detail | Eureka 89 (Melbourne) — gallery 6 ảnh, "Highlights" có credit Google, panel local guide, address |
| 5 | Collections | tab Yours, lưới 6 collection |
| 6 | Ideas — Plan a trip | hai place đã chọn, chip Cafés/Focus, ngày + nơi, các bước Sketch đang chạy |
| 7 | Trip | "Slow morning in Hoan Kiem" — lịch trình, quãng đường, Open the route, chi phí |

Ảnh 4 cố ý là một place ở Melbourne — nó làm bằng chứng cho câu mở đầu
Description nói tới Melbourne, và panel local guide trong ảnh là thứ mục
UGC của Notes đã nói trước với reviewer.

Trước khi chụp: tắt hotspot, sạc pin, đăng nhập tài khoản có collection và
trip. Không cần 9:41 — Apple không bắt.

## Còn thiếu (không làm được từ repo)

- **Screenshots**: chụp từ simulator iPhone 17 Pro Max (6.9" — cỡ Apple ưu tiên,
  tự co xuống cho các cỡ khác), bấm ⌘S trong Simulator. Ba ảnh đầu là ba ảnh
  người dùng thấy trước nhất: Explore (hero ảnh đẹp) → Collections → chi tiết
  địa điểm; rồi Plan và Crew.
- **Category**: đề xuất Primary `Travel`, Secondary `Food & Drink`.
- **Age rating**: xem `app-privacy-labels.md` — trả lời trung thực, dự kiến ra
  13+ chứ không phải 4+.
- **EU trader status** (mục Business): không khai thì app không phát hành được ở
  châu Âu. Với app hướng Việt Nam, có thể bỏ qua và giới hạn khu vực phát hành.
