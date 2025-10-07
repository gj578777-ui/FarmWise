(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-HASH u101)
(define-constant ERR-INVALID-TITLE u102)
(define-constant ERR-INVALID-DESCRIPTION u103)
(define-constant ERR-INVALID-METADATA u104)
(define-constant ERR-POST-ALREADY-EXISTS u105)
(define-constant ERR-POST-NOT-FOUND u106)
(define-constant ERR-INVALID-TIMESTAMP u107)
(define-constant ERR-NOT-REGISTERED u108)
(define-constant ERR-INSUFFICIENT-STAKE u109)
(define-constant ERR-INVALID-CATEGORY u110)
(define-constant ERR-INVALID-REGION u111)
(define-constant ERR-INVALID-CROP u112)
(define-constant ERR-INVALID-POST-TYPE u113)
(define-constant ERR-INVALID-STATUS u114)
(define-constant ERR-MAX-POSTS-EXCEEDED u115)
(define-constant ERR-INVALID-UPDATE-PARAM u116)
(define-constant ERR-UPDATE-NOT-ALLOWED u117)
(define-constant ERR-INVALID-AUTHORITY u118)
(define-constant ERR-INVALID-MIN-STAKE u119)
(define-constant ERR-INVALID-MAX-LENGTH u120)

(define-data-var next-post-id uint u0)
(define-data-var max-posts uint u100000)
(define-data-var min-stake-required uint u100)
(define-data-var authority-contract (optional principal) none)
(define-data-var post-fee uint u50)

(define-map KnowledgePosts
  uint
  {
    hash: (buff 32),
    title: (string-utf8 100),
    description: (string-utf8 500),
    metadata: { category: (string-utf8 50), region: (string-utf8 50), crop: (string-utf8 50) },
    timestamp: uint,
    creator: principal,
    post-type: (string-utf8 20),
    status: bool
  }
)

(define-map PostsByHash
  (buff 32)
  uint
)

(define-map PostUpdates
  uint
  {
    update-title: (string-utf8 100),
    update-description: (string-utf8 500),
    update-metadata: { category: (string-utf8 50), region: (string-utf8 50), crop: (string-utf8 50) },
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-post (id uint))
  (map-get? KnowledgePosts id)
)

(define-read-only (get-post-updates (id uint))
  (map-get? PostUpdates id)
)

(define-read-only (is-post-registered (hash (buff 32)))
  (is-some (map-get? PostsByHash hash))
)

(define-private (validate-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)

(define-private (validate-title (title (string-utf8 100)))
  (if (and (> (len title) u0) (<= (len title) u100))
      (ok true)
      (err ERR-INVALID-TITLE))
)

(define-private (validate-description (desc (string-utf8 500)))
  (if (and (> (len desc) u0) (<= (len desc) u500))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)

(define-private (validate-metadata (meta { category: (string-utf8 50), region: (string-utf8 50), crop: (string-utf8 50) }))
  (begin
    (try! (validate-category (get category meta)))
    (try! (validate-region (get region meta)))
    (try! (validate-crop (get crop meta)))
    (ok true)
  )
)

(define-private (validate-category (cat (string-utf8 50)))
  (if (and (> (len cat) u0) (<= (len cat) u50))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)

(define-private (validate-region (reg (string-utf8 50)))
  (if (and (> (len reg) u0) (<= (len reg) u50))
      (ok true)
      (err ERR-INVALID-REGION))
)

(define-private (validate-crop (crp (string-utf8 50)))
  (if (and (> (len crp) u0) (<= (len crp) u50))
      (ok true)
      (err ERR-INVALID-CROP))
)

(define-private (validate-post-type (ptype (string-utf8 20)))
  (if (or (is-eq ptype "tip") (is-eq ptype "question") (is-eq ptype "article"))
      (ok true)
      (err ERR-INVALID-POST-TYPE))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-INVALID-AUTHORITY))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-min-stake-required (new-min uint))
  (begin
    (asserts! (> new-min u0) (err ERR-INVALID-MIN-STAKE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-AUTHORITY))
    (var-set min-stake-required new-min)
    (ok true)
  )
)

(define-public (set-post-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-AUTHORITY))
    (var-set post-fee new-fee)
    (ok true)
  )
)

(define-public (set-max-posts (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-AUTHORITY))
    (var-set max-posts new-max)
    (ok true)
  )
)

(define-public (create-post
  (hash (buff 32))
  (title (string-utf8 100))
  (description (string-utf8 500))
  (metadata { category: (string-utf8 50), region: (string-utf8 50), crop: (string-utf8 50) })
  (post-type (string-utf8 20))
)
  (let (
        (next-id (var-get next-post-id))
        (current-max (var-get max-posts))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-POSTS-EXCEEDED))
    (try! (validate-hash hash))
    (try! (validate-title title))
    (try! (validate-description description))
    (try! (validate-metadata metadata))
    (try! (validate-post-type post-type))
    (asserts! (is-none (map-get? PostsByHash hash)) (err ERR-POST-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-INVALID-AUTHORITY))))
      (try! (stx-transfer? (var-get post-fee) tx-sender authority-recipient))
    )
    (map-set KnowledgePosts next-id
      {
        hash: hash,
        title: title,
        description: description,
        metadata: metadata,
        timestamp: block-height,
        creator: tx-sender,
        post-type: post-type,
        status: true
      }
    )
    (map-set PostsByHash hash next-id)
    (var-set next-post-id (+ next-id u1))
    (print { event: "post-created", id: next-id })
    (ok next-id)
  )
)

(define-public (update-post
  (post-id uint)
  (update-title (string-utf8 100))
  (update-description (string-utf8 500))
  (update-metadata { category: (string-utf8 50), region: (string-utf8 50), crop: (string-utf8 50) })
)
  (let ((post (map-get? KnowledgePosts post-id)))
    (match post
      p
        (begin
          (asserts! (is-eq (get creator p) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-title update-title))
          (try! (validate-description update-description))
          (try! (validate-metadata update-metadata))
          (map-set KnowledgePosts post-id
            {
              hash: (get hash p),
              title: update-title,
              description: update-description,
              metadata: update-metadata,
              timestamp: block-height,
              creator: (get creator p),
              post-type: (get post-type p),
              status: (get status p)
            }
          )
          (map-set PostUpdates post-id
            {
              update-title: update-title,
              update-description: update-description,
              update-metadata: update-metadata,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "post-updated", id: post-id })
          (ok true)
        )
      (err ERR-POST-NOT-FOUND)
    )
  )
)

(define-public (get-post-count)
  (ok (var-get next-post-id))
)

(define-public (check-post-existence (hash (buff 32)))
  (ok (is-post-registered hash))
)