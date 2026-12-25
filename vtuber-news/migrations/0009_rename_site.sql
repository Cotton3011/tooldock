-- サイト名を「VTuberトピックス」から「VTuberニュース」へ変更
UPDATE articles SET author_name = 'VTuberニュース編集部' WHERE author_name = 'VTuberトピックス編集部';
UPDATE comments SET display_name = 'VTuberニュース 運営' WHERE display_name = 'VTuberトピックス 運営';
