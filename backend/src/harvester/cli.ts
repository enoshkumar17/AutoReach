import { harvestAllAtsJobs } from './index.js';

async function main() {
  console.log('====================================================');
  console.log('       AUTOREACH DIRECT ATS JOB HARVESTER (CLI)     ');
  console.log('====================================================');
  console.log('Fetching live jobs directly from Greenhouse, Ashby & Lever...\n');

  const startTime = Date.now();
  const jobs = await harvestAllAtsJobs({ verifyLinks: true });
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n----------------------------------------------------');
  console.log(`HARVEST SUMMARY (Duration: ${durationSec}s)`);
  console.log('----------------------------------------------------');
  console.log(`Total Active Tech Postings: ${jobs.length}`);
  console.log(`Fresh in <48h:              ${jobs.filter(j => j.isUrgentFresh).length}`);
  console.log(`Internships & Freshers:     ${jobs.filter(j => j.roleType.includes('Intern')).length}`);
  console.log('----------------------------------------------------\n');

  console.log('SAMPLE HARVESTED JOBS:');
  jobs.slice(0, 10).forEach((job, idx) => {
    console.log(`\n[${idx + 1}] ${job.company.toUpperCase()} - ${job.title}`);
    console.log(`    Role Type: ${job.roleType} | Category: ${job.categoryLabel}`);
    console.log(`    Location:  ${job.locations.join(', ')}`);
    console.log(`    Posted:    ${job.postedAgoLabel} (${job.datePosted})`);
    console.log(`    Apply URL: ${job.url}`);
    console.log(`    Status:    ${job.status.toUpperCase()}`);
  });

  console.log('\n====================================================');
  console.log('Done! This module is ready for standalone or app use.');
  console.log('====================================================');
}

main().catch((err) => {
  console.error('[Harvester CLI Error]:', err);
  process.exit(1);
});
