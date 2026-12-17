<?php
/**
 * Plugin Name: RootPatrol Connect
 * Description: View your hosting provider's existing RootPatrol security and uptime results.
 * Version: 0.7.57
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: Microscience
 * License: GPL-2.0-or-later
 * Text Domain: rootpatrol-connect
 */
if (!defined('ABSPATH')) exit;
final class RootPatrol_Connect
{
    const VERSION='0.7.57';
    const OPTION='rootpatrol_connect_connection';
    const CAPABILITY='manage_options';
    private static $pages=['overview'=>'Overview','uptime'=>'Uptime Monitor','malware'=>'Malware Scanner','wordpress'=>'WordPress','reputation'=>'Website Reputation','database'=>'Database scan','administrators'=>'Administrator Security','bots'=>'Bot Protect','settings'=>'Settings'];
    public static function boot()
    {
        add_action('init',static function(){load_plugin_textdomain('rootpatrol-connect',false,dirname(plugin_basename(__FILE__)).'/languages');});
        add_action('admin_menu',[__CLASS__,'menu']);
        add_action('wp_dashboard_setup',[__CLASS__,'widget']);
        add_action('admin_enqueue_scripts',[__CLASS__,'assets']);
        add_action('wp_ajax_rootpatrol_connect_read',[__CLASS__,'ajax']);
        add_action('wp_ajax_rootpatrol_connect_shot',[__CLASS__,'shot']);
    }
    public static function menu()
    {
        add_menu_page('RootPatrol','RootPatrol',self::CAPABILITY,'rootpatrol-connect',[__CLASS__,'page'],'dashicons-shield',81);
        foreach(self::$pages as $key=>$label)add_submenu_page('rootpatrol-connect',__($label,'rootpatrol-connect'),__($label,'rootpatrol-connect'),self::CAPABILITY,$key==='overview'?'rootpatrol-connect':'rootpatrol-connect-'.$key,[__CLASS__,'page']);
    }
    public static function widget()
    {
        if(current_user_can(self::CAPABILITY))wp_add_dashboard_widget('rootpatrol-connect-widget','RootPatrol',[__CLASS__,'widgetContent']);
    }
    public static function widgetContent()
    {
        if(!current_user_can(self::CAPABILITY))return;
        echo '<div class="rpc-root" data-rpc-view="widget"><p role="status">'.esc_html__('Loading website status…','rootpatrol-connect').'</p></div>';
        echo '<p><a href="'.esc_url(admin_url('admin.php?page=rootpatrol-connect-uptime')).'">'.esc_html__('Open uptime monitor','rootpatrol-connect').'</a></p>';
    }
    public static function assets($hook)
    {
        if(!current_user_can(self::CAPABILITY)||($hook!=='index.php'&&strpos($hook,'rootpatrol-connect')===false))return;
        wp_enqueue_style('rootpatrol-connect',plugins_url('assets/connect.css',__FILE__),[],self::VERSION.'-'.(int)@filemtime(__DIR__.'/assets/connect.css'));
        $deps=[];
        if(strpos($hook,'rootpatrol-connect-bots')!==false){
            wp_enqueue_script('rootpatrol-connect-world-map',plugins_url('assets/world-map.js',__FILE__),[],self::VERSION.'-'.(int)@filemtime(__DIR__.'/assets/world-map.js'),true);
            $deps[]='rootpatrol-connect-world-map';
        }
        wp_enqueue_script('rootpatrol-connect',plugins_url('assets/connect.js',__FILE__),$deps,self::VERSION.'-'.(int)@filemtime(__DIR__.'/assets/connect.js'),true);
        $urls=[];foreach(self::$pages as $key=>$label)$urls[$key]=admin_url('admin.php?page='.($key==='overview'?'rootpatrol-connect':'rootpatrol-connect-'.$key));
        wp_localize_script('rootpatrol-connect','RootPatrolConnect',['strings'=>self::strings(),'locale'=>str_replace('_','-',get_user_locale()),'uptimeUrl'=>$urls['uptime'],'malwareUrl'=>$urls['malware'],'urls'=>$urls,'ajax'=>admin_url('admin-ajax.php'),'nonce'=>wp_create_nonce('rootpatrol_connect_read'),'labels'=>['loading'=>__('Loading website status…','rootpatrol-connect'),'unavailable'=>__('Website data is unavailable. Contact your hosting provider.','rootpatrol-connect')]]);
    }
    public static function page()
    {
        if(!current_user_can(self::CAPABILITY))wp_die(esc_html__('Access denied','rootpatrol-connect'));
        $slug=isset($_GET['page'])?sanitize_key(wp_unslash($_GET['page'])):'rootpatrol-connect';
        $key=$slug==='rootpatrol-connect'?'overview':str_replace('rootpatrol-connect-','',$slug);
        if(!isset(self::$pages[$key]))wp_die(esc_html__('Page unavailable','rootpatrol-connect'));
        echo '<div class="wrap rpc-page"><h1>RootPatrol '.esc_html(self::VERSION).' · '.esc_html(__(self::$pages[$key],'rootpatrol-connect')).'</h1>';
        $descriptions=['overview'=>'Security, uptime and reputation at a glance from your hosting provider.','uptime'=>'Availability, response times and incidents from your existing website monitoring.','malware'=>'Malware scan results, severity breakdown and findings per scanner from your hosting provider.','wordpress'=>'WordPress core integrity, plugin checksums, security measures and startup checks.','reputation'=>'Vendor blocklist checks, review instructions and reputation history.','database'=>'Database health, storage composition and cleanup estimates from RootPatrol.','administrators'=>'Administrator account changes and breach monitoring from RootPatrol.','bots'=>'Live bot activity, client breakdown, blocked bot summary and origin maps from RootPatrol.','settings'=>'Read-only connection details for RootPatrol monitoring.'];
        $description=$descriptions[$key]??'Security and uptime measurements from your hosting provider.';
        echo '<p>'.esc_html(__($description,'rootpatrol-connect')).'</p>';
        echo '<div class="rpc-root" data-rpc-view="'.esc_attr($key).'"><p role="status">'.esc_html__('Loading website status…','rootpatrol-connect').'</p></div></div>';
    }
    private static function strings()
    {
        $keys=json_decode((string)file_get_contents(__DIR__.'/languages/strings.json'),true);$out=[];
        foreach(is_array($keys)?$keys:[] as $text)$out[$text]=__($text,'rootpatrol-connect');
        return $out;
    }
    public static function connection()
    {
        if(is_multisite())throw new RuntimeException('WordPress multisite is not supported by this pilot.');
        $c=get_option(self::OPTION,[]);
        if(!is_array($c)||!isset($c['endpoint'],$c['token'],$c['website_url'])||!is_string($c['endpoint'])||!is_string($c['token'])||!is_string($c['website_url']))throw new RuntimeException('Ask your hosting provider to connect this website.');
        $url=wp_parse_url($c['endpoint']);
        if(!$url||($url['scheme']??'')!=='https'||empty($url['host'])||isset($url['user'])||isset($url['pass'])||isset($url['query'])||isset($url['fragment'])||($url['path']??'')!=='/modules/rootpatrol/public/customer-api.php'||!in_array($url['port']??443,[443,8443],true)||!preg_match('/^[a-f0-9]{24}\.[a-f0-9]{64}$/D',$c['token']))throw new RuntimeException('The hosting connection is invalid.');
        if(untrailingslashit(home_url('/'))!==untrailingslashit($c['website_url']))throw new RuntimeException('The connection belongs to another website URL.');
        return $c;
    }
    /** An incident screenshot (WebP) from RootPatrol: the same capability and nonce as the report, only this website's pictures */
    public static function shot()
    {
        if(!current_user_can(self::CAPABILITY)){status_header(403);exit;}
        check_ajax_referer('rootpatrol_connect_read','nonce');
        $id=isset($_GET['id'])&&is_string($_GET['id'])?$_GET['id']:'';$size=isset($_GET['size'])&&$_GET['size']==='full'?'full':'thumb';
        if(!preg_match('/^[a-f0-9]{16}$/D',$id)){status_header(404);exit;}
        try{$c=self::connection();}catch(Throwable $e){status_header(503);exit;}
        $r=wp_remote_get($c['endpoint'].'?shot='.$id.'&size='.$size,['headers'=>['Authorization'=>'Bearer '.$c['token'],'Accept'=>'image/webp'],'timeout'=>15,'redirection'=>0,'sslverify'=>true,'limit_response_size'=>2097152,'cookies'=>[]]);
        $body=is_wp_error($r)?'':(string)wp_remote_retrieve_body($r);
        if(is_wp_error($r)||wp_remote_retrieve_response_code($r)!==200||strpos((string)wp_remote_retrieve_header($r,'content-type'),'image/webp')!==0||substr($body,0,4)!=='RIFF'||substr($body,8,4)!=='WEBP'){status_header(404);exit;}
        header_remove('Expires');header_remove('Pragma');
        header('Content-Type: image/webp');header('Cache-Control: private, max-age=86400');header('X-Content-Type-Options: nosniff');header('Content-Length: '.strlen($body));
        echo $body;exit;
    }
    public static function ajax()
    {
        if(!current_user_can(self::CAPABILITY))wp_send_json_error(['message'=>__('Access denied','rootpatrol-connect')],403);
        check_ajax_referer('rootpatrol_connect_read','nonce');
        if(($_SERVER['REQUEST_METHOD']??'')!=='POST')wp_send_json_error(['message'=>__('Access denied','rootpatrol-connect')],405);
        $reference='';
        try{
            $day=isset($_POST['day'])?$_POST['day']:'';
            if(!is_string($day)||($day!==''&&!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)))throw new RuntimeException('Invalid calendar day.');
            $c=self::connection();
            $r=wp_remote_get($c['endpoint'].($day!==''?'?day='.rawurlencode($day):''),['headers'=>['Authorization'=>'Bearer '.$c['token'],'Accept'=>'application/json'],'timeout'=>15,'redirection'=>0,'sslverify'=>true,'limit_response_size'=>524288,'cookies'=>[]]);
            if(is_wp_error($r))throw new RuntimeException('api_unavailable');
            if(wp_remote_retrieve_response_code($r)!==200){
                $failure=json_decode(wp_remote_retrieve_body($r),true);
                $reason=is_array($failure)?($failure['code']??''):'';
                $candidate=is_array($failure)?($failure['request_id']??''):'';$reference=is_string($candidate)&&preg_match('/^[a-f0-9]{16}$/D',$candidate)?$candidate:'';
                $known=['access_denied','monitoring_disabled','rate_limited','internal_backend_error'];
                throw new RuntimeException(in_array($reason,$known,true)?$reason:(wp_remote_retrieve_response_code($r)===403?'access_denied':'api_unavailable'));
            }
            $data=json_decode(wp_remote_retrieve_body($r),true);
            $expected=strtolower((string)wp_parse_url($c['website_url'],PHP_URL_HOST));
            if(!is_array($data)||($data['schema']??0)!==1||($data['website']??'')!==$expected||!isset($data['uptime'],$data['security']))throw new RuntimeException('Website data is unavailable. Contact your hosting provider.');
            if($day!==''&&($data['uptime']['selected_day']['date']??'')!==$day)throw new RuntimeException('Website data is unavailable. Contact your hosting provider.');
            nocache_headers();wp_send_json_success($data);
        }catch(Throwable $e){
            $safe=['WordPress multisite is not supported by this pilot.','Ask your hosting provider to connect this website.','The hosting connection is invalid.','The connection belongs to another website URL.'];
            $messages=['api_unavailable'=>'The hosting connection is temporarily unavailable. Please try again later.',
                'access_denied'=>'This website connection is no longer authorized. Ask your hosting provider to reconnect this website.',
                'monitoring_disabled'=>'Your hosting provider has disabled access to website monitoring.',
                'rate_limited'=>'Too many requests. Please wait a minute and try again.',
                'internal_backend_error'=>'Website data could not be loaded due to a hosting service error. Please contact your hosting provider.'];
            $reason=$e->getMessage();$message=$messages[$reason]??(in_array($reason,$safe,true)?$reason:'Website data is unavailable. Contact your hosting provider.');
            nocache_headers();wp_send_json_error(['message'=>__($message,'rootpatrol-connect'),'code'=>isset($messages[$reason])?$reason:'connection_error','reference'=>$reference],503);
        }
    }
}
RootPatrol_Connect::boot();
