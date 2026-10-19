async function check(name: string, url: string) {
  try {
    const res = await fetch(url);
    console.log(`${name}: HTTP ${res.status}`);
  } catch (e: any) {
    console.log(`${name}: error ${e.message}`);
  }
}

async function run() {
  await check('hashicorp', 'https://boards-api.greenhouse.io/v1/boards/hashicorp/jobs');
  await check('zapier', 'https://boards-api.greenhouse.io/v1/boards/zapier/jobs');
  await check('automattic', 'https://boards-api.greenhouse.io/v1/boards/automattic/jobs');
  await check('docker', 'https://boards-api.greenhouse.io/v1/boards/docker/jobs');
  await check('confluent', 'https://boards-api.greenhouse.io/v1/boards/confluent/jobs');
  await check('snowflake', 'https://boards-api.greenhouse.io/v1/boards/snowflake/jobs');
  await check('nutanix', 'https://boards-api.greenhouse.io/v1/boards/nutanix/jobs');
}

run();
