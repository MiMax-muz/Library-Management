<?php
declare(strict_types=1);
require_once __DIR__.'/BookService.php';
return static function(Router $r,array $c): void {
 $db=function(bool $write=false)use($c){$p=Database::connection($c['db']);Auth::requireRoles($p,$write?['admin','librarian']:[]);return $p;};
 $r->add('GET','/api/books',function()use($db){$p=$db();$reader=Auth::user($p)['vai_tro']==='user';Response::json((new BookService($p))->listing($_GET,$reader));});
 $r->add('GET','/api/books/:id',function($a)use($db){Response::json((new BookService($db()))->detail(Input::id($a['id'])));});
 $r->add('POST','/api/books',function()use($db){Response::json((new BookService($db(true)))->save(Input::body()),201);});
 $r->add('PUT','/api/books/:id',function($a)use($db){Response::json((new BookService($db(true)))->save(Input::body(),Input::id($a['id'])));});
 $r->add('DELETE','/api/books/:id',function($a)use($db){(new BookService($db(true)))->delete(Input::id($a['id']));Response::json(null,204);});
 $r->add('POST','/api/books/:id/copies',function($a)use($db){Response::json((new BookService($db(true)))->copy(Input::id($a['id']),Input::body()),201);});
 $r->add('PUT','/api/books/:id/copies/:copy',function($a)use($db){Response::json((new BookService($db(true)))->copy(Input::id($a['id']),Input::body(),Input::id($a['copy'])));});
 $r->add('DELETE','/api/copies/:id',function($a)use($db){(new BookService($db(true)))->delete(Input::id($a['id']),true);Response::json(null,204);});
 $r->add('GET','/api/authors/search',function()use($db){
  $p=$db();$q=$_GET['q']??'';$limit=$_GET['limit']??6;$offset=$_GET['offset']??0;
  if(!is_string($q)||mb_strlen(trim($q))>100||filter_var($limit,FILTER_VALIDATE_INT)===false||filter_var($offset,FILTER_VALIDATE_INT)===false)throw new ApiException(422,'INVALID_SEARCH','Thông tin tìm tác giả không hợp lệ.');
  $limit=(int)$limit;$offset=(int)$offset;
  if($limit<1||$limit>20||$offset<0||$offset>1000000)throw new ApiException(422,'INVALID_SEARCH','Thông tin tìm tác giả không hợp lệ.');
  $term=str_replace(['\\','%','_'],['\\\\','\\%','\\_'],trim($q));$pattern='%'.$term.'%';
  $total=(int)Input::query($p,'SELECT COUNT(*) FROM tac_gia WHERE ho_ten LIKE ?',[$pattern])->fetchColumn();
  $items=Input::query($p,'SELECT tac_gia_id,ho_ten FROM tac_gia WHERE ho_ten LIKE ? ORDER BY ho_ten,tac_gia_id LIMIT '.$limit.' OFFSET '.$offset,[$pattern])->fetchAll();
  Response::json(['items'=>$items,'total'=>$total]);
 });
 $r->add('POST','/api/authors/batch',function()use($db){
  $p=$db(true);$names=Input::body()['names']??null;
  if(!is_array($names)||!array_is_list($names)||count($names)<1||count($names)>20)throw new ApiException(422,'INVALID_AUTHORS','Cần từ 1 đến 20 tên tác giả.');
  $clean=[];
  foreach($names as $name){
   $value=Input::text(['ho_ten'=>$name],'ho_ten',100);
   $key=mb_strtolower($value);
   if(isset($clean[$key]))throw new ApiException(422,'DUPLICATE_AUTHOR','Tên tác giả trong nhóm không được trùng nhau.');
   $clean[$key]=$value;
  }
  $ids=Input::transaction($p,function()use($p,$clean){
   $ids=[];
   foreach($clean as $name){
    $matches=Input::query($p,'SELECT tac_gia_id FROM tac_gia WHERE BINARY LOWER(TRIM(ho_ten))=BINARY LOWER(?) LIMIT 2',[$name])->fetchAll(PDO::FETCH_COLUMN);
    if(count($matches)>1)throw new ApiException(409,'AMBIGUOUS_AUTHOR','Có nhiều tác giả trùng tên. Hãy chọn tác giả từ kết quả tìm kiếm.');
    $id=$matches[0]??null;
    if(!$id){Input::query($p,'INSERT INTO tac_gia(ho_ten) VALUES (?)',[$name]);$id=$p->lastInsertId();}
    $ids[]=(int)$id;
   }
   return $ids;
  });
  Response::json(['tac_gia_ids'=>$ids],201);
 });
 $tables=['categories'=>['the_loai','the_loai_id',['ma_the_loai','ten_the_loai']],'authors'=>['tac_gia','tac_gia_id',['ho_ten']],'publishers'=>['nha_xuat_ban','nha_xuat_ban_id',['ten_nha_xuat_ban']],'locations'=>['vi_tri_luu_tru','vi_tri_id',['the_loai_id','ma_vi_tri','mo_ta']]];
 foreach($tables as $route=>[$table,$key,$fields]){
  $r->add('GET','/api/'.$route,function()use($db,$table){Response::json($db()->query('SELECT * FROM '.$table)->fetchAll());});
  $save=function(?int $id=null)use($db,$table,$key,$fields){$p=$db(true);$d=Input::body();$values=[];foreach($fields as $f)$values[]=$f==='the_loai_id'?Input::id($d[$f]??null):Input::text($d,$f,$f==='ma_the_loai'?20:($f==='ma_vi_tri'?40:100));
   if($table==='vi_tri_luu_tru'){$code=Input::query($p,'SELECT ma_the_loai FROM the_loai WHERE the_loai_id=?',[$values[0]])->fetchColumn();if(!$code||!str_starts_with($values[1],$code.'-')||strlen($values[1])<=strlen($code)+1)throw new ApiException(422,'INVALID_LOCATION','Mã vị trí phải có dạng MA_THE_LOAI-KE.');}
   if($id){
    $old=Input::query($p,'SELECT * FROM '.$table.' WHERE '.$key.'=?',[$id])->fetch();
    if(!$old)throw new ApiException(404,'NOT_FOUND','Không có mục danh mục.');
    if($table==='the_loai' && $old['ma_the_loai']!==$values[0] && Input::query($p,'SELECT vi_tri_id FROM vi_tri_luu_tru WHERE the_loai_id=? LIMIT 1',[$id])->fetch())throw new ApiException(409,'CATEGORY_IN_USE','Không đổi mã thể loại đã có vị trí.');
    $values[]=$id;Input::query($p,'UPDATE '.$table.' SET '.implode(',',array_map(fn($f)=>$f.'=?',$fields)).' WHERE '.$key.'=?',$values);
   }
   else Input::query($p,'INSERT INTO '.$table.'('.implode(',',$fields).') VALUES ('.implode(',',array_fill(0,count($fields),'?')).')',$values);
   Response::json([$key=>$id??(int)$p->lastInsertId()],$id?200:201);
  };
  $r->add('POST','/api/'.$route,fn()=>$save());
  $r->add('PUT','/api/'.$route.'/:id',fn($a)=>$save(Input::id($a['id'])));
  $r->add('DELETE','/api/'.$route.'/:id',function($a)use($db,$table,$key){Input::query($db(true),'DELETE FROM '.$table.' WHERE '.$key.'=?',[Input::id($a['id'])]);Response::json(null,204);});
 }
};
