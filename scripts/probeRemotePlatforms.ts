import fs from 'fs';

async function testRemotePlatforms() {
  // Test RemoteOK API
  try {
    const res = await fetch('https://remoteok.com/api', {
      headers: {
        'User-Agent': 'JobRadar/1.0 (job discovery engine; contact@jobradar.local)',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(6000)
    });
    console.log('RemoteOK API status:', res.status);
    if (res.ok) {
      const data: any = await res.json();
      console.log('RemoteOK items count:', Array.isArray(data) ? data.length : 0);
      if (Array.isArray(data) && data.length > 1) {
        console.log('Sample RemoteOK item:', {
          company: data[1]?.company,
          position: data[1]?.position,
          location: data[1]?.location,
          url: data[1]?.url,
          apply_url: data[1]?.apply_url
        });
      }
    }
  } catch (err: any) {
    console.log('RemoteOK failed:', err.message);
  }

  // Test Jobicy API
  try {
    const res = await fetch('https://jobicy.com/api/v2/remote-jobs?count=10&tag=backend', {
      headers: {
        'User-Agent': 'JobRadar/1.0',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(6000)
    });
    console.log('Jobicy API status:', res.status);
    if (res.ok) {
      const data: any = await res.json();
      console.log('Jobicy job count:', data.jobsCount || data.jobs?.length);
      if (data.jobs?.[0]) {
        console.log('Sample Jobicy item:', {
          company: data.jobs[0].companyName,
          title: data.jobs[0].jobTitle,
          geo: data.jobs[0].jobGeo,
          url: data.jobs[0].url
        });
      }
    }
  } catch (err: any) {
    console.log('Jobicy failed:', err.message);
  }

  // Test YC Work at a Startup
  try {
    const res = await fetch('https://www.workatastartup.com/api/jobs', {
      headers: {
        'User-Agent': 'JobRadar/1.0',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(5000)
    });
    console.log('YC API status:', res.status);
  } catch (err: any) {
    console.log('YC API failed:', err.message);
  }
}

testRemotePlatforms();
