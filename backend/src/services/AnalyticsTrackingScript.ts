/**
 * AnalyticsTrackingScript
 *
 * Generates a lightweight (~1KB) JavaScript tracking snippet for deployed landing pages.
 * The script sends pageview and conversion events via navigator.sendBeacon().
 */

import { logger } from '../config/logger';

export class AnalyticsTrackingScript {
  /**
   * Generate the tracking script for a deployment.
   * @param deploymentId UUID of the ProjectDeployment
   * @param analyticsEndpoint Base URL for the analytics API (e.g., https://api.emotix.app)
   * @param version Script version for cache-busting
   */
  static generate(deploymentId: string, analyticsEndpoint: string, version: string = '1.0.0'): string {
    return `<!-- Emotix Analytics v${version} -->
<script>
(function(){
  var d="${deploymentId}",e="${analyticsEndpoint}/api/analytics/event";
  function s(t,x){try{var b=JSON.stringify(Object.assign({deploymentId:d,type:t,timestamp:new Date().toISOString()},x));navigator.sendBeacon?navigator.sendBeacon(e,b):fetch(e,{method:"POST",body:b,keepalive:true})}catch(err){}}
  function u(){var p=new URLSearchParams(location.search);return p.get("utm_source")||""}
  document.addEventListener("DOMContentLoaded",function(){s("pageview",{referrer:document.referrer||"direct",path:location.pathname,screenWidth:screen.width,utmSource:u()})});
  document.addEventListener("submit",function(ev){var f=ev.target;if(f&&f.tagName==="FORM"){s("conversion",{formId:f.id||f.getAttribute("name")||"unknown"})}},true);
})();
</script>`;
  }

  /**
   * Inject the tracking script into an HTML string before closing </body> tag.
   * Returns the modified HTML, or original if no </body> found.
   */
  static injectIntoHtml(html: string, deploymentId: string, analyticsEndpoint: string, version: string = '1.0.0'): string {
    const script = this.generate(deploymentId, analyticsEndpoint, version);
    const bodyCloseIndex = html.lastIndexOf('</body>');

    if (bodyCloseIndex === -1) {
      logger.warn('No </body> tag found in HTML, appending tracking script at end', { deploymentId });
      return html + '\n' + script;
    }

    return html.slice(0, bodyCloseIndex) + script + '\n' + html.slice(bodyCloseIndex);
  }
}

export const analyticsTrackingScript = new AnalyticsTrackingScript();
