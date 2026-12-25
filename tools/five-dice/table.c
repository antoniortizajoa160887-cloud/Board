/* What is still to come in Five Dice, played perfectly: works out the average for every set of open boxes and
   every sum in the upper boxes, and packs it into src/games/five-dice/perfect.ts (used by the hint and by Pip).
   gcc -O2 -o /tmp/table tools/five-dice/table.c -lm && /tmp/table /tmp/five.bin
   (echo "/** Made by tools/five-dice/table.c. */"; echo "export default '$(base64 -w0 /tmp/five.bin)';") > src/games/five-dice/perfect.ts
   Bytes: 8192 x uint16 (points x 100 without the bonus, by open boxes), then 64 x 8 x 64 x uint8
   (chance of the bonus x 255, by open upper boxes, number of open lower boxes and sum so far). */
#include <math.h>
#include <stdio.h>
#include <string.h>
#define MAXP 32
static int nset, id_of[16807], len[500], dice[500][5], more[500][6], full[252], nfull, parts[252][MAXP], nparts[252], score[252][13];
static float V[8192][64];
static int code(const int *d, int n) { int s[5], a = 0; memcpy(s, d, n * sizeof(int)); for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) if (s[j] < s[i]) { int t = s[i]; s[i] = s[j]; s[j] = t; } for (int i = 0; i < n; i++) a = a * 7 + s[i]; return a; }
static void grow(int *d, int n, int from) { int i = nset++; id_of[code(d, n)] = i; len[i] = n; memcpy(dice[i], d, sizeof(int) * 5); if (n < 5) for (int v = from; v <= 6; v++) { d[n] = v; grow(d, n + 1, v); } }
static int box(int b, const int *d) {
  int c[7] = {0}, sum = 0, top = 0, two = 0, run = 0, best = 0;
  for (int i = 0; i < 5; i++) { c[d[i]]++; sum += d[i]; }
  for (int v = 1; v <= 6; v++) { if (c[v] > top) top = c[v]; if (c[v] == 2) two = 1; run = c[v] ? run + 1 : 0; if (run > best) best = run; }
  if (b < 6) return c[b + 1] * (b + 1);
  switch (b) { case 6: return top >= 3 ? sum : 0; case 7: return top >= 4 ? sum : 0; case 8: return (top == 3 && two) || top == 5 ? 25 : 0; case 9: return best >= 4 ? 30 : 0; case 10: return best >= 5 ? 40 : 0; case 11: return top == 5 ? 50 : 0; }
  return sum;
}
int main(int argc, char **argv) {
  int d[5]; grow(d, 0, 1);
  for (int i = 0; i < nset; i++) {
    if (len[i] < 5) { for (int v = 1; v <= 6; v++) { memcpy(d, dice[i], sizeof d); d[len[i]] = v; more[i][v - 1] = id_of[code(d, len[i] + 1)]; } continue; }
    int f = nfull++; full[f] = i;
    for (int b = 0; b < 13; b++) score[f][b] = box(b, dice[i]);
    for (int m = 0; m < 32; m++) { int n = 0, k; for (int j = 0; j < 5; j++) if (m >> j & 1) d[n++] = dice[i][j]; int p = id_of[code(d, n)]; for (k = 0; k < nparts[f] && parts[f][k] != p; k++); if (k == nparts[f]) parts[f][nparts[f]++] = p; }
  }
  int order[500], no = 0; for (int n = 4; n >= 0; n--) for (int i = 0; i < nset; i++) if (len[i] == n) order[no++] = i;
  static float val[500], next[500];
  for (int u = 0; u < 64; u++) V[0][u] = u == 63 ? 35 : 0;
  for (int s = 1; s < 8192; s++) for (int u = 0; u < 64; u++) {
    for (int f = 0; f < nfull; f++) { float m = -1; for (int b = 0; b < 13; b++) if (s >> b & 1) { int v = score[f][b], w = b < 6 ? (u + v > 63 ? 63 : u + v) : u; float x = v + V[s & ~(1 << b)][w]; if (x > m) m = x; } val[full[f]] = m; }
    for (int r = 0; r < 2; r++) {
      memcpy(next, val, sizeof val);
      for (int k = 0; k < no; k++) { int i = order[k]; float a = 0; for (int v = 0; v < 6; v++) a += next[more[i][v]]; next[i] = a / 6; }
      for (int f = 0; f < nfull; f++) { float m = 0; for (int k = 0; k < nparts[f]; k++) if (next[parts[f][k]] > m) m = next[parts[f][k]]; val[full[f]] = m; }
    }
    float a[500]; memcpy(a, val, sizeof a); for (int k = 0; k < no; k++) { int i = order[k]; float t = 0; for (int v = 0; v < 6; v++) t += a[more[i][v]]; a[i] = t / 6; }
    V[s][u] = a[0];
  }
  printf("a perfect game brings %.2f points\n", V[8191][0]);
  FILE *o = fopen(argv[1], "wb"); double worst = 0, sum = 0; long n = 0;
  for (int s = 0; s < 8192; s++) { unsigned v = (unsigned)lrintf((V[s][63] - 35) * 100); fputc(v & 255, o); fputc(v >> 8, o); }
  static double q[64][8][64]; static int cnt[64][8];
  for (int s = 0; s < 8192; s++) { int low = __builtin_popcount(s >> 6); cnt[s & 63][low]++; for (int u = 0; u < 64; u++) q[s & 63][low][u] += (V[s][u] - V[s][63] + 35) / 35; }
  for (int a = 0; a < 64; a++) for (int l = 0; l < 8; l++) for (int u = 0; u < 64; u++) { q[a][l][u] /= cnt[a][l]; fputc((int)lrint(q[a][l][u] * 255), o); }
  for (int s = 0; s < 8192; s++) for (int u = 0; u < 64; u++) { double e = fabs(V[s][63] - 35 + 35 * q[s & 63][__builtin_popcount(s >> 6)][u] - V[s][u]); sum += e; n++; if (e > worst) worst = e; }
  fclose(o); printf("packing is off by %.2f on average, %.2f at most\n", sum / n, worst);
}
