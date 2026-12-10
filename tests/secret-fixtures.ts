const join2 = (...parts: string[]) => parts.join("");

export const FAKE: Record<string, string> = {
  "private-key": join2("-----BEGIN RSA ", "PRIVATE KEY-----"),
  "aws-access-key": join2("AK", "IA", "Q3EXAMPLE7KEY2XZ"),
  "github-token": join2("gh", "p_", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"),
  "gitlab-token": join2("gl", "pat-", "aB3dE5gH7jK9mN1pQ3sT"),
  "anthropic-key": join2("sk-", "ant-", "api03-", "Zx9".repeat(16)),
  "openai-key": join2("sk-", "proj-", "Qw8".repeat(16)),
  "slack-token": join2("xo", "xb-", "1234567890-0987654321-AbCdEfGhIjKl"),
  "slack-webhook": join2("https://hooks.", "slack.com/services/", "T0000ABCD/B0000EFGH/xyzXYZ123456"),
  "google-api-key": join2("AI", "za", "Sy", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q"),
  "stripe-key": join2("sk", "_live_", "4eC39HqLyjWDarjtT1zdp7dc"),
  "sendgrid-key": join2("SG", ".", "a".repeat(22), ".", "b".repeat(43)),
  "notion-token": join2("nt", "n_", "1a2b3c4d5e".repeat(4), "xyz"),
  "npm-token": join2("np", "m_", "a1b2c3d4e5".repeat(3), "f6g7h8"),
};

export const NEAR_MISSES = [
  "Paste your Notion secret (ntn_…) in its place.",
  "We used sk-learn-is-a-python-library-for-models in the pilot.",
  "AKIA is the prefix of an AWS key id.",
  "ghp_short is not a token.",
  "-----BEGIN PUBLIC KEY-----",
  "xoxb-",
  "The sk_live_ prefix marks a live Stripe key.",
];
