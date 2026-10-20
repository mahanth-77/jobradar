async function checkBundleStrings() {
  const scriptUrl = 'https://jobradar-dql.pages.dev/assets/index-DG4csh-i.js'
  const jsRes = await fetch(scriptUrl)
  const js = await jsRes.text()

  const categories = [
    'closed_unavailable',
    'manual_review',
    'excluded_over_2_yoe',
    'eligible_internship',
    'confirmed_fresher_new_grad',
    'confirmed_0_to_2_yoe',
    'experience_not_specified'
  ]

  console.log('--- CHECKING CONTRACT STRINGS IN DEPLOYED JS BUNDLE ---')
  for (const cat of categories) {
    console.log(`Contains "${cat}":`, js.includes(cat))
  }
}

checkBundleStrings()
