insert into masters(name,bio) values ('Анна','Мастер ногтевого сервиса'),('Мария','Стилист по волосам');
insert into offers(mid,title,price,minutes,gap) values(1,'Маникюр с покрытием',2500,90,15),(1,'Классический маникюр',1600,60,15),(2,'Стрижка и укладка',3200,75,15),(2,'Вечерняя укладка',2400,60,0);
update masters set photo='/studio0.webp' where id=1;
update masters set photo='/studio1.webp' where id=2;
insert into works(mid,key) values (2,'/studio3.webp'),(1,'/studio2.webp');
