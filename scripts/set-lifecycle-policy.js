const { execSync } = require('child_process');
const path = require('path');

const lifecycleFile = path.resolve(__dirname, '../gcs-lifecycle.json');

try {
  console.log("Detecting Firebase Cloud Function Cloud Storage buckets...");
  
  // List all buckets in the active project in JSON format
  const bucketsOutput = execSync("gcloud storage buckets list --format=json").toString();
  const buckets = JSON.parse(bucketsOutput);
  
  // Staging source code for Firebase Functions v2 lives in buckets starting with 'gcf-sources-' or 'gcf-v2-sources-'
  const targetBuckets = buckets.filter(b => b.name.startsWith("gcf-"));
  
  if (targetBuckets.length === 0) {
    console.log("No Functions build staging buckets (gcf-*) found yet. Run your first deploy first!");
    process.exit(0);
  }

  console.log(`Found ${targetBuckets.length} target staging bucket(s).`);
  for (const bucket of targetBuckets) {
    console.log(`Applying 14-day automatic purge lifecycle to: gs://${bucket.name}`);
    execSync(`gcloud storage buckets update gs://${bucket.name} --lifecycle-file="${lifecycleFile}"`);
    console.log(`✓ Applied successfully to gs://${bucket.name}`);
  }
  
  console.log("Storage lifecycle configuration complete!");
} catch (err) {
  console.error("Error setting lifecycle policy. Ensure gcloud CLI is authenticated and active:");
  console.error(err.message);
}
