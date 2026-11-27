angular.module('inventario.controllers', ['ngCordova'])
    .controller('inventarioCtrl', function ($scope, $stateParams, $timeout, $ionicPopup, $ionicLoading, ionicMaterialMotion, $http, $cordovaToast, $state) {
        var text = '';
        var limite1 = localStorage.getItem('limite1')
        var limite2 = localStorage.getItem('limite2')
        $scope.titulo = "Inventario Día " + localStorage.getItem('diaInventario');
        $scope.longitud = 0;
        $scope.orden = '';
        $scope.inventario = []
        $scope.hasMore = false;
        $scope.$on('$ionicView.enter', function (e) {
            $scope.showAll()
            $scope.text = '';
        });
        //Escaneo
        $(document).unbind('keypress');
        $(document).on("keypress", function (event) {
            if (event.keyCode === 13) {
                event.preventDefault();
                $scope.scan();

            } else {
                text += String.fromCharCode(event.keyCode);
            }
        });
        //se activa cuando se escanea un producto 
        $scope.solicitarPermisoConteoManual = function () {
            console.log(text);
            var barcode = text;
            text = '';
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql = "SELECT * FROM inventario WHERE barcode = ?  ORDER BY prd_name LIMIT 1";
                tx.executeSql(sql, [barcode], (tx, result) => {
                    if (result.rows.length > 0) {
                        db.readTransaction(function (tx) {
                            var sql1 = "SELECT * FROM inventario WHERE barcode = ? AND qty>scan  ORDER BY prd_name ";
                            tx.executeSql(sql1, [barcode], (tx, result1) => {
                                if (result1.rows.length > 0) {
                                    alert(result1.rows.length)
                                } else {
                                    var customTemplate = '<b style="align:center">No se  producto</b><br>';
                                    $ionicPopup.show({
                                        template: customTemplate,
                                        title: '<b>Mensaje</b>',
                                        buttons: [{
                                            text: 'Aceptar',
                                            type: 'accent',
                                        },]
                                    });
                                }
                            }, function (tx, error) {
                                alert(error.message)
                            });
                        });
                    } else {
                        var customTemplate = '<b style="align:center">No se encontro producto</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }
                }, function (tx, error) {
                    alert(error.message)
                });
            });
        }

        $scope.scan = function () {
            console.log(text);
            var barcode = text;
            text = '';
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql = "SELECT * FROM inventario WHERE barcode = ?  ORDER BY prd_name";
                tx.executeSql(sql, [barcode], (tx, result) => {
                    if (result.rows.length > 0) {
                        if (result.rows.length > 1) {
                            db.readTransaction(function (tx) {
                                var sql1 = "SELECT * FROM inventario WHERE barcode = ? AND qty>scan  ORDER BY prd_name limit 1";
                                tx.executeSql(sql1, [barcode], (tx, result1) => {
                                    if (result1.rows.length > 0) {
                                        var id_codigo = result1.rows.item(0).id
                                        var bar_code = result1.rows.item(0).barcode
                                        $scope.scan2(id_codigo, bar_code);
                                    } else {
                                        var customTemplate = '<b style="align:center">El producto a escanear no se puede agregar en exceso ya que se presenta en varios lotes.</b><br>';
                                        $ionicPopup.show({
                                            template: customTemplate,
                                            title: '<b>Mensaje</b>',
                                            buttons: [{
                                                text: 'Aceptar',
                                                type: 'accent',
                                            },]
                                        });
                                    }
                                }, function (tx, error) {
                                    alert(error.message)
                                });
                            });
                        } else {
                            var id_codigo = result.rows.item(0).id
                            var bar_code = result.rows.item(0).barcode
                            $scope.scan2(id_codigo, bar_code);
                        }
                    } else {
                        var customTemplate = '<b style="align:center">No se encontro producto con código de barra: ' + barcode + '</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }
                }, function (tx, error) {
                    //alert(error.message)
                });
            });
        }

        $scope.scan2 = function (id_codigo, barcode) {
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql = "SELECT * FROM inventario WHERE id = ?  ORDER BY prd_name LIMIT 1";
                tx.executeSql(sql, [id_codigo], (tx, result) => {
                    if (result.rows.length > 0) {
                        db.transaction(function (tx) {
                            var query = "UPDATE inventario SET scan = scan + 1 WHERE id = ?";
                            tx.executeSql(query, [result.rows.item(0).id],
                                function (tx, result2) {
                                    if (result2.rowsAffected != 0) {
                                        db.readTransaction(function (tx) {
                                            var sql2 = "SELECT * FROM inventario WHERE id = ?  ORDER BY prd_name LIMIT 1";
                                            tx.executeSql(sql2, [id_codigo], (tx, result3) => {
                                                $scope.limite = 30;
                                                if (result3.rows.length > $scope.limite) {
                                                    $scope.hasMore = true;
                                                } else {
                                                    $scope.hasMore = false;
                                                }
                                                if (result3.rows.length > 0) {
                                                    localStorage.setItem('last', result3.rows.item(0).prd_code)
                                                    var data = [{
                                                        id: result3.rows.item(0).id,
                                                        prd_code: result3.rows.item(0).prd_code,
                                                        prd_name: result3.rows.item(0).prd_name,
                                                        qty: result3.rows.item(0).qty,
                                                        barcode: result3.rows.item(0).barcode,
                                                        scan: result3.rows.item(0).scan
                                                    }]
                                                    // var index = $scope.inventario.map(function(e) { return e.barcode; }).indexOf(barcode);
                                                    // console.log(index);
                                                    buscarIndice(id_codigo, barcode, data, asignarValor);
                                                    if (data[0].scan > data[0].qty) {
                                                        var uri = getAbsPath() + 'www/sounds/bad.mp3';
                                                        var my_media = new Media(uri, function () { }, function () { });
                                                        my_media.play();
                                                        setTimeout(function () {
                                                            my_media.stop();
                                                            my_media.release();
                                                        }, 1000);
                                                        $scope.showmessage('Producto Agregado en Exceso');
                                                    } else {
                                                        var uri = getAbsPath() + 'www/sounds/good.mp3';
                                                        var my_media = new Media(uri, function () { }, function () { });
                                                        my_media.play();
                                                        setTimeout(function () {
                                                            my_media.stop();
                                                            my_media.release();
                                                        }, 1000);
                                                    }
                                                }
                                            }, function (tx, error) { alert(error.message) });
                                        });

                                    } else {
                                        var uri = getAbsPath() + 'www/sounds/notfound.mp3';
                                        var my_media = new Media(uri, function () { }, function () { });
                                        my_media.play();
                                        setTimeout(function () {
                                            my_media.stop();
                                            my_media.release();
                                        }, 1000);
                                        $scope.pepeneo.length = 0;
                                        $scope.showmessage('El producto no se actualizo al escanear');
                                    }
                                }, function (tx, error) {
                                    alert(error.message)
                                });
                        });
                    } else {
                        var customTemplate = '<b style="align:center">No se encontro producto</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }
                }, function (tx, error) {
                    alert(error.message)
                });
            });

        }
        function buscarIndice(id, barcode, data, callback) {
            var indice = $scope.inventario.map(function (e) { return e.id; }).indexOf(id);
            callback(indice, data);
        }

        function asignarValor(indice, data) {

            if (indice == -1) {
                $scope.inventario = alasql("SELECT * FROM ? ", [data]);
                $scope.$apply();
            } else {
                $scope.inventario[indice].scan = data[0].scan;
                $scope.$apply();
                console.log($scope.inventario[indice]);
            }
        }

        $scope.verificarParametroConteoManual = function (key, p) {
            if (localStorage.getItem("desarrollo") == 1) {
                var url = getServerPath() + '&action=verificarParametroConteoManual&format=json&metodoEnvio=POST';
            } else {
                var url = getServerPath() + '&action=verificarParametroConteoManual&format=json&metodoEnvio=POST';
            }
            $http.get(url, {})
                .success(function (data, status, headers, config) {
                    //Si el parametro esta activo es necesario solicitar el permiso para pepenar manualmente
                    if (data[0].estado == 1) {
                        $scope.isConteoManualConAutorizacion = true
                        $scope.solicitarPermisoConteoManual(key, p)
                    } else {
                        $scope.manualInput(key, p)
                    }
                })
                .error(function (data, status, header, config) {
                    alert('Error al conectar con el servidor');
                });
        }

        $scope.solicitarPermisoConteoManual = function (key, p) {
            var customTemplate =
                '<b style="align:center">Solicitar permiso para conteo manual</b><br>' +
                '<label class="item item-input"><input id="usr" type="text" placeholder="Usuario"></label>' +
                '<label class="item item-input"><input id="pwd" type="text" placeholder="Contraseña"></label>';

            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Conteo Manual</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Aceptar',
                    type: 'accent',
                    onTap: function (e) {
                        if (localStorage.getItem("desarrollo") == 1) {
                            var url = getServerPath() + '&action=solicitarPermisoConteoManual&format=json&formaEnvio=POST';
                        } else {
                            var url = getServerPath() + '&action=solicitarPermisoConteoManual&format=json&formaEnvio=POST';
                        }
                        $http.post(url, { usr: $('#usr').val(), pwd: $('#pwd').val() })
                            .success(function (data, status, headers, config) {
                                //Si el parametro esta activo es necesario solicitar el permiso para pepenar manualmente
                                if (data[0].permiso == 1) {
                                    $scope.manualInput(key, p)
                                } else {
                                    alert("Usted no tiene permisos para ingresar productos manualmente, solicitelo a su supervisor o al administrador del sistema.")
                                }
                            })
                            .error(function (data, status, header, config) {
                                console.log(data)
                                alert('Error al conectar con el servidor');
                            });
                        $scope.isConteoManualConAutorizacion = false
                    }
                }]
            });
        }

        $scope.manualInput = function (key, p) {
            text = '';
            // console.log(p)
            var customTemplate =
                '<b style="align:center">' + p.prd_name + '</b><br>' +
                'Digite el conteo manual ' +
                '<label class="item item-input"><input id="ordQrty" type="number" ></label>';

            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Conteo  Manual</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Aceptar',
                    type: 'accent',
                    onTap: function (e) {

                        connexionDatabase();
                        //ExcQuery('UPDATE detalle SET scan = scan + ' + $('#ordQrty').val() + ' WHERE prd_code = "' + p.prd_code + '" AND cod_venta = "' + localStorage.getItem('cod_venta') + '"', function () { 'ok' }, function () { 'ERR' })
                        var query = "UPDATE inventario SET scan = scan+ ?  WHERE prd_code = ? ";
                        db.transaction(function (tx) {
                            tx.executeSql(query, [$('#ordQrty').val(), p.prd_code], function (tx, result) {
                                console.log(result);
                                if (result.rowsAffected != 0) {
                                    db.readTransaction(function (tx, result) {
                                        var query2 = "SELECT * FROM inventario WHERE prd_code = ? ORDER BY prd_name LIMIT 1";
                                        tx.executeSql(query2, [p.prd_code], function (tx, result2) {
                                            text = '';
                                            var data = {
                                                prd_code: result2.rows.item(0).prd_code,
                                                prd_name: result2.rows.item(0).prd_name,
                                                qty: result2.rows.item(0).qty,
                                                barcode: result2.rows.item(0).barcode,
                                                scan: result2.rows.item(0).scan
                                            }
                                            $scope.inventario[key].scan = data.scan;
                                            $scope.$apply();
                                            console.log($scope.inventario[key]);
                                            localStorage.setItem('last', p.prd_code)
                                            if (data.scan > data.qty) {
                                                var uri = getAbsPath() + 'www/sounds/bad.mp3';
                                                var my_media = new Media(uri, function () { }, function () { });
                                                my_media.play();
                                                setTimeout(function () {
                                                    my_media.stop();
                                                    my_media.release();
                                                }, 1000);
                                                $scope.showmessage('Producto Agregado en Exceso');
                                            } else {
                                                var uri = getAbsPath() + 'www/sounds/good.mp3';
                                                var my_media = new Media(uri, function () { }, function () { });
                                                my_media.play();
                                            }
                                        }, function (tx, error) {
                                            text = '';
                                            alert(error.message);
                                        })


                                        //igualar el texto porque queda guardado en el imput

                                    });
                                } else {
                                    var customTemplate = '<b style="align:center">No se actualizo el campo</b><br>';
                                    $ionicPopup.show({
                                        template: customTemplate,
                                        title: '<b>Mensaje</b>',
                                        buttons: [{
                                            text: 'Aceptar',
                                            type: 'accent',
                                        },]
                                    });
                                }
                            }, function (tx, err) {
                                text = '';
                                console.log(tx, err)
                            })
                        })


                    }
                }]
            });
        }
        $scope.buscarProductos = function () {
            var search = $("#search").val()
            //alert(search)P
            if (search != '') {
                db.readTransaction(function (tx) {
                    var sql = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + " AND prd_name LIKE '%" + search + "%' OR barcode LIKE '%" + search + "%' ORDER BY prd_name ASC";
                    console.log(sql)
                    tx.executeSql(sql, [], (tx, resultSet) => {
                        $scope.limite = 700;
                        if (resultSet.rows.length > $scope.limite) {
                            $scope.hasMore = true;
                        } else {
                            $scope.hasMore = false;
                        }
                        if (resultSet.rows.length > 0) {
                            localStorage.setItem('busqueda', search)
                            var arr = []
                            for (var w = 0; w < resultSet.rows.length; w++) {
                                arr.push(resultSet.rows.item(w));
                                if (w == (resultSet.rows.length - 1)) {
                                    $scope.inventario = alasql('SELECT * FROM ?  ORDER BY prd_name ASC', [arr]);
                                    $scope.$apply();
                                    console.log($scope.inventario)
                                }
                            }
                        } else {
                            $scope.inventario.length = 0;
                            var customTemplate = '<b style="align:center">No se encontro registros</b><br>';
                            $ionicPopup.show({
                                template: customTemplate,
                                title: '<b>Mensaje</b>',
                                buttons: [{
                                    text: 'Aceptar',
                                    type: 'accent',
                                },]
                            });
                        }

                    })
                });
            } else {
                alert("Ingrese Busqueda")
            }

        }
        $scope.resolver = function (p) {
            text = '';
            var customTemplate =
                '<b style="align:center">' + p.prd_name + '</b><br>' +
                'Ingrese la cantidad a remover ' +
                '<label class="item item-input"><input id="ordQrty" type="number" ></label>';

            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Resolver</b>',
                buttons: [{
                    text: 'Cancel',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Resolver',
                    type: 'accent',
                    onTap: function (e) {
                        console.log((p.scan - $('#ordQrty').val()))
                        if (p.scan < $('#ordQrty').val()) {
                            text = '';
                            var customTemplate = 'La cantidad ingresada es mayor a la cantidad escaneada';
                            $ionicPopup.show({
                                template: customTemplate,
                                title: '<b>Mensaje</b>',
                                buttons: [{
                                    text: 'OK',
                                    type: 'accent',
                                    onTap: function (e) {

                                    }
                                }]
                            });
                        } else {
                            connexionDatabase();
                            //ExcQuery('UPDATE detalle SET scan = scan + ' + $('#ordQrty').val() + ' WHERE prd_code = "' + p.prd_code + '" AND cod_venta = "' + localStorage.getItem('cod_venta') + '"', function () { 'ok' }, function () { 'ERR' })
                            var query = "UPDATE inventario SET scan = ?  WHERE prd_code = ?";
                            db.transaction(function (tx) {
                                text = '';
                                var valor = p.scan - $('#ordQrty').val()
                                tx.executeSql(query, [valor, p.prd_code], function (tx, result) {
                                    if (result.rowsAffected != 0) {
                                        p.scan = valor
                                        alert("Actualizado correctamente")
                                    } else {
                                        alert("No se logro actualizar el campo")
                                    }

                                }, function (tx, err) {
                                    console.log(tx, err)
                                })
                            })
                        }


                    }
                }]
            });
        }
        $scope.sendOrden = function () {
            var customTemplate = '<b style="align:center">Esta seguro de realizar la acción</b>'

            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Enviar Pedido</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Enviar',
                    type: 'accent',
                    onTap: function (e) {
                        //hacer una colsulta
                        db.readTransaction(function (tx) {
                            var sql = "SELECT distinct * FROM inventario WHERE scan>0";
                            tx.executeSql(sql, [], (tx, result) => {
                                if (result.rows.length > 0) {
                                    $ionicLoading.show({ template: 'Enviando' });
                                    var data = ''
                                    var list = []
                                    for (var i = 0; i < result.rows.length; i++) {
                                        data = data + result.rows.item(i).prd_code + '#' + result.rows.item(i).scan + ';';
                                        if (data.length > 8000) {
                                            list.push(data)
                                            data = ''
                                        }
                                        if (i == result.rows.length - 1) {
                                            if (data != '') {
                                                list.push(data)
                                            }
                                        }
                                    }
                                    //console.log(list)
                                    var contador = 0;
                                    for (var x = 0; x < list.length; x++) {
                                        if (x == list.length - 1) {
                                            var opcion = 1;
                                        } else {
                                            var opcion = 0;
                                        }
                                        var data = {
                                            'usuario': localStorage.getItem('user'),
                                            'lista': list[x].substring(0, list[x].length - 1),
                                            'fecha': result.rows.item(0).date,
                                            'enviarCorreo': opcion
                                        }
                                        if (localStorage.getItem("desarrollo") == 1) {
                                            var path = getServerPath() + '&action=actualizarInventario&formaEnvio=POST&format=json';
                                        } else {
                                            var path = getServerPath() + '&action=actualizarInventario&formaEnvio=POST&format=json';
                                        }
                                        $http.post(path, data).success(function (response) {
                                            $ionicLoading.hide();
                                            if (response[0].status == 'successfull') {
                                                if (contador == list.length - 1) {
                                                    console.log(response)
                                                    alert("Inventario Enviado Exitosamente.")
                                                    $state.go('app.inventario_resumen');
                                                    var query = "DELETE FROM inventario"
                                                    db.transaction(function (tx) {
                                                        tx.executeSql(query, [], function (tx, result) {
                                                            console.log("Inventario eliminado del dispositivo");
                                                        }, function (tx, error) { alert(error.message) });
                                                    });
                                                }
                                            } else {

                                                $ionicLoading.hide();
                                                alert('Error al enviar el inventario')

                                            }
                                            contador = contador + 1;
                                        }).error(function (error) {
                                            $ionicLoading.hide();
                                            alert('Error al enviar, no se conecto con el servidor');
                                        });
                                    }
                                } else {
                                    console.log('No hay productos a enviar')
                                    alert('No hay productos a enviar');
                                }
                            })
                        })
                    }
                }]
            });
        }
        $scope.showAll = function () {
            $scope.inventario = []
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql2 = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + " ORDER BY id ASC";
                console.log(sql2)
                tx.executeSql(sql2, [], function (tx, result) {
                    $scope.limite = 700;
                    if (result.rows.length > $scope.limite) {
                        $scope.hasMore = true;
                    } else {
                        $scope.hasMore = false;
                    }
                    $scope.inventario.length = 0;
                    if (result.rows.length > 0) {
                        var arr = []

                        for (var i = 0; i < result.rows.length; i++) {
                            arr.push(result.rows.item(i));
                            if (i == (result.rows.length - 1)) {
                                $scope.inventario = alasql('SELECT * FROM ?  ORDER BY id ASC', [arr]);
                                $scope.$apply();
                            }
                        }
                    } else {
                        $scope.inventario.length = 0;
                        var customTemplate = '<b style="align:center">La orden no presenta productos</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }

                }, function (tx, error) { alert(error.message) })
            });
        }
        $scope.getBodega = function () {
            $scope.inventario = []
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql2 = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + " AND bodega=1 ORDER BY prd_name ASC";
                tx.executeSql(sql2, [], function (tx, result) {
                    console.log(result)
                    $scope.limite = 700;
                    if (result.rows.length > $scope.limite) {
                        $scope.hasMore = true;
                    } else {
                        $scope.hasMore = false;
                    }
                    $scope.inventario.length = 0;
                    if (result.rows.length > 0) {
                        var arr = []

                        for (var i = 0; i < result.rows.length; i++) {
                            arr.push(result.rows.item(i));
                            if (i == (result.rows.length - 1)) {
                                $scope.inventario = alasql('SELECT * FROM ?  ORDER BY prd_name ASC', [arr]);
                                console.log($scope.inventario.length)
                                $scope.$apply();
                            }
                        }
                    } else {
                        $scope.inventario.length = 0;
                        var customTemplate = '<b style="align:center">La orden no presenta productos</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }

                }, function (tx, error) { alert(error.message) })
            });
        }
        $scope.getItemError = function () {
            $scope.inventario = []
            connexionDatabase();
            db.readTransaction(function (tx) {
                var sql2 = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + " AND scan > qty ORDER BY prd_name ASC";
                tx.executeSql(sql2, [], function (tx, result) {
                    $scope.limite = 700;
                    if (result.rows.length > $scope.limite) {
                        $scope.hasMore = true;
                    } else {
                        $scope.hasMore = false;
                    }
                    if (result.rows.length > 0) {
                        var arr = []
                        for (var i = 0; i < result.rows.length; i++) {
                            arr.push(result.rows.item(i));
                            if (i == (result.rows.length - 1)) {
                                $scope.inventario = alasql('SELECT * FROM ? WHERE scan > qty ORDER BY prd_name ASC', [arr]);
                                $scope.$apply();
                                $timeout(function () {
                                    ionicMaterialMotion.fadeSlideIn({
                                        selector: '.animate-fade-slide-in .item'
                                    });
                                }, 200);
                            }
                        }
                    } else {
                        $scope.inventario.length = 0;
                        var customTemplate = '<b style="align:center">El Inventario no presenta errores</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }

                }, function (tx, error) { alert(error.message) })
            });

        }
        $scope.getIncompleto = function () {
            $scope.inventario = []
            var search = $("#search").val()
            if (search != '') {
                var sql = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + "  AND  prd_name LIKE '%" + search + "%' and scan < qty AND oculto=0 ORDER BY prd_name ASC";
            } else {
                var sql = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + "  AND  scan < qty AND oculto=0 ORDER BY prd_name ASC";
            }
            connexionDatabase();
            db.readTransaction(function (tx) {

                tx.executeSql(sql, [], (tx, resultSet) => {
                    if (resultSet.rows.length > 0) {
                        $scope.limite = 700;
                        if (resultSet.rows.length > $scope.limite) {
                            $scope.hasMore = true;
                        } else {
                            $scope.hasMore = false;
                        }
                        var arr = []
                        $scope.inventario.length = 0;
                        for (var w = 0; w < resultSet.rows.length; w++) {
                            arr.push(resultSet.rows.item(w));
                            if (w == (resultSet.rows.length - 1)) {
                                $scope.inventario = alasql('SELECT * FROM ? WHERE scan < qty ORDER BY prd_name ASC', [arr]);
                                $scope.$apply();
                                console.log($scope.inventario)

                            }
                        }
                    } else {
                        $scope.inventario.length = 0;
                        var customTemplate = '<b style="align:center">NO hay productos pendientes</b><br>';
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }
                });
            });

        }
        $scope.loadMore = function () {
            $scope.$broadcast('scroll.infiniteScrollComplete');
            if ($scope.inventario.length > $scope.limite) {
                $scope.limite += 700;
                $scope.$broadcast('scroll.refreshComplete');
                $scope.hasMore = true;
                if ($scope.limite > $scope.inventario.length) {
                    $scope.hasMore = false;
                }
            } else {
                $scope.hasMore = false;
            }
        }
        $scope.ocultarItem = function (key, p) {
            var customTemplate = '¿Seguro que quieres ocultar el producto, el producto solo aparecera en lista completa?';
            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Ocultar Producto</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Aceptar',
                    type: 'accent',
                    onTap: function (e) {
                        connexionDatabase();
                        //ExcQuery('UPDATE detalle SET scan = scan + ' + $('#ordQrty').val() + ' WHERE prd_code = "' + p.prd_code + '" AND cod_venta = "' + localStorage.getItem('cod_venta') + '"', function () { 'ok' }, function () { 'ERR' })
                        var query = "UPDATE inventario SET oculto = 1  WHERE prd_code = ?";
                        db.transaction(function (tx) {
                            tx.executeSql(query, [p.prd_code], function (tx, result) {

                                $scope.inventario.splice(key, 1);
                                $scope.$apply();

                            }, function (tx, err) {
                                text = '';
                                console.log(tx, err)
                            })
                        })
                    }
                }]
            });


        }
        $scope.resetPepeneo = function () {
            var customTemplate = '¿Seguro que quieres reiniciar el conteo del inventario del Día: ' + localStorage.getItem('diaInventario') + '?';
            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Reiniciar Conteo</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Aceptar',
                    type: 'accent',
                    onTap: function (e) {
                        connexionDatabase();
                        db.transaction(function (tx) {
                            var query = "UPDATE inventario SET scan = 0,oculto=0 WHERE id between " + limite1 + " AND " + limite2 + " ";
                            console.log(query)
                            tx.executeSql(query, [],
                                function (tx, result) {
                                    $scope.inventario = [];
                                    var customTemplate = 'La lista se reinicio con exito';
                                    $ionicPopup.show({
                                        template: customTemplate,
                                        title: '<b>Mensaje</b>',
                                        buttons: [{
                                            text: 'OK',
                                            type: 'accent',
                                            onTap: function (e) {

                                            }
                                        }]
                                    });
                                }, function (tx, error) {
                                    alert(error.message)
                                });
                        });
                    }
                }]
            });
        }
        $scope.getLast = function () {
            if (localStorage.getItem('last') != null) {
                connexionDatabase();
                db.readTransaction(function (tx, result) {
                    var query2 = "SELECT * FROM inventario WHERE prd_code = ? ORDER BY prd_name LIMIT 1";
                    tx.executeSql(query2, [localStorage.getItem('last')], function (tx, result) {
                        if (result.rows.length > 0) {
                            var data = [{
                                prd_code: result.rows.item(0).prd_code,
                                prd_name: result.rows.item(0).prd_name,
                                qty: result.rows.item(0).qty,
                                barcode: result.rows.item(0).barcode,
                                scan: result.rows.item(0).scan

                            }]
                            $scope.inventario = alasql("SELECT * FROM ? ", [data]);
                            $scope.$apply();
                        } else {
                            alert('No hay datos escaneados');
                        }

                    }, function (tx, error) {
                        alert(error.message);
                    })
                });
            } else {
                alert('No se encontro registro');
            }

        }
        $scope.faltantes = function () {
            connexionDatabase();
            db.readTransaction(function (tx) {
                var search = $("#search").val()
                if (search != '') {
                    var sql2 = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + "  AND prd_name LIKE '%" + search + "%' AND oculto=1 ORDER BY prd_name ASC";
                } else {
                    var sql2 = "SELECT * FROM inventario WHERE id between " + limite1 + " AND " + limite2 + "  AND  oculto=1 ORDER BY prd_name ASC";
                }
                console.log(sql2)
                tx.executeSql(sql2, [], function (tx, result) {
                    console.log(result)
                    $scope.limite = 700;
                    if (result.rows.length > $scope.limite) {
                        $scope.hasMore = true;
                    } else {
                        $scope.hasMore = false;
                    }
                    if (result.rows.length > 0) {
                        var arr = []

                        for (var i = 0; i < result.rows.length; i++) {
                            arr.push(result.rows.item(i));
                            if (i == (result.rows.length - 1)) {
                                $scope.inventario = alasql('SELECT * FROM ?', [arr]);
                                $scope.$apply();
                            }
                        }
                    } else {
                        $scope.inventario.length = 0;
                        var search = $("#search").val()
                        if (search != '') {
                            var customTemplate = "<b style='align:center'>El inventario no presenta productos faltantes con la busqueda " + search + " </b><br>";
                        } else {
                            var customTemplate = '<b style="align:center">El inventario no presenta productos faltantes </b><br>';
                        }
                        $ionicPopup.show({
                            template: customTemplate,
                            title: '<b>Mensaje</b>',
                            buttons: [{
                                text: 'Aceptar',
                                type: 'accent',
                            },]
                        });
                    }

                }, function (tx, error) { alert(error.message) })
            });
        }
        $scope.ordenar = function (orden) {
            if (orden != '') {
                if (orden == 1) {
                    $scope.showAll();
                } else if (orden == 2) {
                    $scope.getBodega();
                } else if (orden == 3) {
                    $scope.getIncompleto();
                } else if (orden == 4) {
                    $scope.getItemError();
                } else {
                    $scope.faltantes();
                }
            }
        };
        $scope.showmessage = function (mensaje) {
            var customTemplate = '<b style="align:center">' + mensaje + '</b><br>';
            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Mensaje</b>',
                buttons: [{
                    text: 'Aceptar',
                    type: 'accent',
                },]
            });
        }

    })


