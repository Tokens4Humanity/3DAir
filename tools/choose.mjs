// Exercise the same searchable picker as the user, including its click and
// focus handlers. Allow image checks to start with Layers closed.
export async function choose(page,id,value){
 const trigger=page.locator('#'+id)
 const reveal=await trigger.isHidden()&&await page.locator('#sceneSettings #'+id).count()
 if(reveal)await page.locator('#layers').click()
 await trigger.click()
 await page.locator('#'+id+'-list [role=option][data-value="'+value+'"]').click()
 if(reveal&&await trigger.isVisible())await page.locator('#layers').click()
}
