# Personalized Movie Recommender

A web app that recommends movies from a few ratings. It uses **collaborative filtering (ALS matrix factorization)** trained on the **MovieLens 20M** dataset, with posters and details from **TMDB**.

**Live demo: [recsys-movie-recommender.vercel.app](https://recsys-movie-recommender.vercel.app)**

| Home | Rating movies |
|---|---|
| ![Home page](docs/home.jpg) | ![Rating page](docs/rate.jpg) |

---

## Results at a glance

On held-out ratings, the model's top-10 recommendations are about **twice as accurate as recommending the most popular movies**. The quick method the website uses for new visitors performs as well as the fully trained user vectors. Details are in [Evaluation](#evaluation).

| Method | Precision@10 | Recall@10 | NDCG@10 | Hit rate@10 | Catalog coverage |
|---|---|---|---|---|---|
| Popularity baseline | 0.110 | 0.102 | 0.147 | 52.4% | 0.3% |
| ALS, trained user vectors | 0.221 | 0.232 | 0.304 | 79.0% | 6.1% |
| **ALS, website method (all ratings)** | **0.237** | **0.234** | **0.325** | 77.3% | 4.4% |
| ALS, website method (15 ratings) | 0.144 | 0.171 | 0.209 | 67.2% | 5.2% |

---

## How it works

### 1. Training (offline, Python)
- **Data:** MovieLens 20M, with 20,000,263 ratings from 138,493 users on 26,744 movies.
- **Model:** Alternating Least Squares from the [`implicit`](https://github.com/benfred/implicit) library, with 128 latent factors, regularization 0.12 and 25 iterations.
- `implicit` is built for implicit feedback, so the star ratings are used as **confidence weights**: a higher rating means a stronger signal that the user interacted with the movie.
- Training produces one 128-dimensional vector per movie. The vectors are exported as a raw `float32` file (`data/item_factors.f32`) that the web server loads.

```python
# notebooks/01_data_and_training.ipynb: 138,493 users x 26,744 movies, ratings as values
mat = coo_matrix(
    (v, (u, i)),
    shape=(len(user_id_to_idx), len(item_id_to_idx))
).tocsr()

model = AlternatingLeastSquares(
    factors=128,
    regularization=0.12,
    iterations=25,
)
model.fit(mat)
```

### 2. Recommending for a new visitor (online, TypeScript)
A visitor isn't in the training data, so the model has no trained vector for them. The API route (`app/api/recommend/route.ts`) builds one on the fly:

1. Each rating gets a weight of **rating − 3**. A 5 becomes +2, a 1 becomes −2, and a 3 is neutral and ignored.
2. The user vector is the weighted average of the rated movies' vectors. Liked movies pull it toward them and disliked movies push it away.
3. Every movie in the catalog is scored with a dot product, and a min-heap keeps the **top 2,500**. Movies the user already rated are excluded.
4. The top 600 are enriched with TMDB metadata: poster, year, runtime, language, genres and director.

Scoring the whole catalog takes milliseconds and needs no retraining, which is what makes a live demo possible. The evaluation below checks that this shortcut doesn't cost accuracy.

The core of it, from `app/api/recommend/route.ts`:

```ts
function buildUserVector(ratings: RatingInput[]) {
  // Weighted average of item vectors using centered ratings: w = rating - 3
  const u = new Float32Array(cols);
  let denom = 0;

  for (const r of ratings) {
    const idx = movieIdToIndex.get(r.movieId);
    if (idx === undefined) continue;

    const w = r.rating - 3.0;
    if (w === 0) continue;

    denom += Math.abs(w);

    const base = idx * cols;
    for (let j = 0; j < cols; j++) {
      u[j] += w * itemFactors[base + j];
    }
  }

  if (denom > 0) {
    for (let j = 0; j < cols; j++) u[j] /= denom;
  }
  return u;
}
```

```ts
// Score all items, then keep the top 2,500 that the user hasn't rated
const scores = new Float32Array(rows);
for (let i = 0; i < rows; i++) scores[i] = dotItemWithUser(i, u);
const topPool = topKFromScores(scores, TOP_K_POOL, exclude);
```

### 3. The website (Next.js)
- **Onboarding:** 250 well-known movies, picked for diversity across genres and decades (built in notebook 03).
- **Results:** a ranked list of 50. You can filter by decade, runtime, language and genre, and mark movies as watched. The list refills from further down your ranking.
- Ratings stay in your browser's local storage. There are no accounts.

---

## Evaluation

Notebook: [`notebooks/04_offline_evaluation.ipynb`](notebooks/04_offline_evaluation.ipynb). All numbers in this README come from that notebook's saved output.

**Setup**
- **Split:** for every user, a random 20% of their ratings is held out (seed 42). ALS is retrained on the other 80% with the same hyperparameters as the deployed model.
- **Relevant:** a held-out movie the user rated **4 stars or higher**.
- **Test users:** 10,000 users sampled at random from those with at least one relevant held-out movie.
- **Recommendations:** each method returns 10 movies the user hasn't rated in the training set.

How the split and the metrics are computed (excerpts from the notebook):

```python
# Per-user random 80/20 split
rng = np.random.default_rng(SEED)
ratings["r"] = rng.random(len(ratings))
ratings["pct"] = ratings.groupby("u")["r"].rank(pct=True)
test_mask = ratings["pct"].values <= 0.2
```

```python
# For each test user: top-10 recommendations vs. their relevant held-out movies
hit = np.array([i in relset for i in recs], dtype=np.float32)
n_hit = hit.sum()
precisions.append(n_hit / K)
recalls.append(n_hit / len(relset))
idcg = discounts[:min(len(relset), K)].sum()
ndcgs.append((hit * discounts).sum() / idcg)
```

**What the numbers say**
- **ALS roughly doubles accuracy over popularity:** 2.0x to 2.2x on precision and NDCG. On average, about 2.4 of the website's 10 picks are movies the user went on to rate 4 or 5 stars, compared with 1.1 for the popularity list.
- **The website shortcut works.** Building a user vector by averaging rated movies scores the same or slightly better than the user vectors learned during training (NDCG 0.325 vs 0.304). So the live site loses nothing by skipping retraining.
- **More ratings help.** With only 15 ratings per user, about what a visitor gives during onboarding, the model still beats popularity by 30% on precision and 42% on NDCG, but it falls well short of using all ratings. That's why the rating page encourages 10 or more.
- **Personalization means variety.** The popularity baseline only ever recommends 0.3% of the catalog, about 70 movies. ALS recommendations cover 17 to 23 times as much.

---

## Limitations

- **Ratings as confidence.** In training, the `implicit` library treats every rating, even a 1-star, as a positive interaction. Low ratings only push the user away at recommendation time, through the rating − 3 weight. An explicit-feedback model might use negative ratings better.
- **Filters only search the top 600.** Only the top 600 of the 2,500-movie pool get TMDB metadata, to stay within TMDB's rate limits. Filters can only match movies in that top 600, so a strict combination of filters can return fewer than 50 results.
- **No hyperparameter tuning.** The settings (128 factors, regularization 0.12, 25 iterations) were chosen once, not tuned with a search.
- **Evaluation design.** The split is random, not time-based, and test users have far more ratings (about 116 on average) than a site visitor. Results come from one seed and a 10,000-user sample.
- **Catalog ends in 2015.** MovieLens 20M stops in March 2015, so newer movies can't be recommended. Movies with very few ratings have weak vectors.
- **Notebooks assume Colab.** Notebooks 01 to 03 read from and write to Google Drive. The exported outputs are committed in `data/`, so the website runs without re-running them.

---

## Run it locally

Requires Node.js 20 or newer.

```bash
git clone https://github.com/BAKER-2/recsys-movie-recommender.git
cd recsys-movie-recommender
npm install
cp .env.example .env.local   # then paste your free TMDB API key into .env.local
npm run dev                  # open http://localhost:3000
```

Without a TMDB key, recommendations still work but have no posters or metadata.

To reproduce the evaluation (Python 3.10+, 8 GB RAM recommended, a few minutes on a laptop):

```bash
pip install -r notebooks/requirements.txt
jupyter execute notebooks/04_offline_evaluation.ipynb   # downloads MovieLens 20M on first run
```

---

## Repository structure

```text
.
├── app/
│   ├── page.tsx                 # Home: intro + popular movies carousel
│   ├── rate/page.tsx            # Onboarding: rate movies
│   ├── results/page.tsx         # Ranked recommendations + filters
│   ├── api/recommend/route.ts   # Builds the user vector, scores all movies, enriches with TMDB
│   ├── components/              # Header and footer
│   └── lib/                     # Formatting and local-storage helpers
├── data/                        # Model outputs loaded by the API
│   ├── item_factors.f32         # 26,744 x 128 movie vectors (float32)
│   ├── item_factors_shape.json
│   ├── movie_ids.json           # row index -> MovieLens movieId
│   ├── movieId_to_tmdb.json     # MovieLens movieId -> TMDB id
│   └── home_popular_80.json     # Homepage carousel
├── notebooks/
│   ├── 01_data_and_training.ipynb    # Load MovieLens 20M, train ALS
│   ├── 02_recommender_serving.ipynb  # Prototype of the recommendation step
│   ├── 03_web_export.ipynb           # Export model + build the onboarding list
│   ├── 04_offline_evaluation.ipynb   # Offline evaluation vs popularity baseline
│   └── requirements.txt              # Python packages for the notebooks
├── public/
│   ├── onboarding_250_diverse.json   # Movies shown on the rating page
│   └── images/bg.jpg
└── docs/                        # README screenshots
```

---

## Tech stack

- **Modeling:** Python, Polars, pandas, NumPy, SciPy, `implicit` (ALS), Google Colab
- **Web:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Data sources:** [MovieLens 20M](https://grouplens.org/datasets/movielens/20m/) (GroupLens) and the [TMDB API](https://www.themoviedb.org/documentation/api)
- **Hosting:** Vercel

---

## Authors

- **Baker Husein**
- **Isla Haoues**

Built as the final project for a recommender systems course.

## License and data

The code is MIT licensed (see [LICENSE](LICENSE)). MovieLens data is provided by GroupLens under its own [terms of use](https://files.grouplens.org/datasets/movielens/ml-20m-README.html). This product uses the TMDB API but is not endorsed or certified by TMDB.
