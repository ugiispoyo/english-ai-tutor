function createWords(value: string): ReadonlySet<string> {
  return new Set(value.trim().toLowerCase().split(/\s+/));
}

export const englishFunctionWords = createWords(`
    i me my mine myself
    you your yours yourself
    he him his himself
    she her hers herself
    it its itself
    we us our ours ourselves
    they them their theirs themselves

    am is are was were
    be been being
    do does did
    have has had
    can could will would
    shall should may might must

    the a an
    this that these those
    some any each every
    much many few several
    neither either both

    and but or because
    although though unless
    while since when whenever
    if then than

    what which who whom whose
    where why how

    with without from into
    onto through about between
    under over above below
    before after during
    for of at in on to by

    not never
`);

export const indonesianFunctionWords = createWords(`
    saya aku kamu anda
    dia beliau mereka
    kami kita kalian
    gue gua lo lu

    adalah merupakan
    yang ini itu
    tersebut
    seorang sebuah

    dan atau tetapi tapi
    namun karena sebab
    sehingga supaya agar
    meskipun walaupun
    kalau jika apabila
    ketika saat

    dengan tanpa
    dari ke di pada
    untuk oleh tentang
    antara terhadap

    tidak bukan
    belum sudah telah
    sedang masih akan
    pernah jangan
    bisa dapat harus
    perlu ingin mau

    apa apakah siapa
    kapan dimana
    kenapa mengapa
    bagaimana gimana

    juga saja hanya
    semua setiap
    beberapa banyak sedikit

    banget dong deh
    sih kok lah
    nggak enggak gak ga
    udah dah
    lagi
`);

export const englishVocabulary = createWords(`
    hello hi hey thanks thank goodbye sorry
    yes no okay please

    good great nice excellent
    bad happy sad tired hungry
    ready busy difficult easy
    reliable accurate efficient effective

    morning afternoon evening night
    today tomorrow yesterday tonight
    week month year years

    go goes went gone going
    come came coming
    work works worked working
    study studying studied
    learn learning learned
    speak speaks speaking spoken
    read reading write writes writing written
    eat eats ate eating eaten
    drink drank drinking
    sleep slept sleeping
    watch watched watching
    walk walked walking
    run runs running ran

    make makes made making
    take takes took taking taken
    get gets got getting
    give gives gave given
    know knows knew known
    think thinks thought thinking
    understand understands understood
    explain explains explained
    mean means meant
    help helps helped
    need needs needed
    want wants wanted
    like likes liked
    love loves loved

    start started starting
    finish finished finishing
    fix fixed fixing
    build built building
    create created creating
    develop developed developing
    maintain maintaining
    review reviewed
    discuss discussed
    improve improved improving
    complete completed
    send sent sending
    receive received

    people person room house home
    office school teacher student
    friend friends family brother sister
    child children answer answers
    question questions problem problems
    task tasks meeting meetings

    english language sentence sentences
    word words meaning difference
    grammar vocabulary translation
    correct incorrect example examples
    past present future tense

    thanks welcome sure
    really very too quite
    now later soon always
    usually often sometimes
    together again enough more most
    better best different
    new old first last
    here there

    time money book coffee food
    water movie film report
    document requirements strategy
    deployment authentication

    borrowed borrow lend
    weather ice boat beans cake
    moon rolling page midnight oil
`);

export const indonesianVocabulary = createWords(`
    halo hai selamat
    pagi siang sore malam
    terima kasih maaf
    iya ya baik bagus

    makan minum tidur
    lapar haus capek lelah
    senang sedih marah
    sehat sakit

    pergi datang pulang
    jalan berjalan berlari
    bekerja kerja belajar
    membaca menulis
    berbicara bicara
    ngomong bilang mengatakan

    lihat melihat
    dengar mendengar
    tahu tau mengetahui
    pikir berpikir
    mengerti paham memahami

    buat bikin membuat
    ambil mengambil
    kasih memberi memberikan
    bawa membawa
    kirim mengirim
    kabar mengabari
    beritahu memberitahu

    mulai memulai
    selesai menyelesaikan
    perbaiki memperbaiki
    mengembangkan dikembangkan
    memeriksa pemeriksaan
    menjalankan dijalankan
    menggunakan gunakan pakai
    memilih pilihan
    menghitung

    orang rumah kamar
    kantor sekolah guru murid
    teman keluarga
    anak kakak adik
    pekerjaan waktu uang

    bahasa inggris indonesia
    inggrisnya indonesianya
    kata kalimat arti artinya
    maksud maksudnya
    beda bedanya perbedaan
    contoh terjemahan
    terjemahkan artikan
    jelaskan menjelaskan
    penjelasan pertanyaan
    jawaban jawab
    benar salah

    sekarang nanti besok kemarin
    tadi hari minggu bulan tahun
    sebentar lama cepat lambat
    mudah sulit susah

    baru setelah sebelum
    lebih kurang
    sekali sering jarang
    selalu kadang
    langsung kembali
    ulang lanjut
    tolong coba

    rapat tugas masalah
    proyek tim pengguna
    pembayaran pesanan
    kebutuhan perubahan
    hasil data
`);

export const neutralVocabulary = createWords(`
    api sdk ui ux
    backend frontend fullstack
    server database
    bug bugs code coding
    software hardware
    laptop computer
    javascript typescript python rust
    node react fastify
    mongodb redis
    esp32 wifi
    dashboard website application
    internet online offline
    email chat
    client user admin
    feature fitur
    error status request response
    endpoint token
    deploy deployment
    pull merge commit branch
    sprint meeting
    manager developer engineer
    project system sistem
    test testing benchmark
    model ai llm
    docker github
    hotel taxi bus
    radio video audio
    digital local global
    normal original final
    total detail
    oke ok
    jakarta bogor depok
    ruma rumaisha
`);
