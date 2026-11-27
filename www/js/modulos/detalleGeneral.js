angular.module('detalleGeneral.controllers', ['ngCordova', 'detalle.services'])
.controller('detalleGeneralCtrl', function (
    $cordovaFile,
    $anchorScroll,
    $location,
    $rootScope,
    $ionicPopup,
    $state,
    $scope,
    $stateParams,
    $ionicLoading,
    $timeout,
    $http,
    $q,
    ionicMaterialInk,
    ionicMaterialMotion,
    pepeneoService
) {

    var ventasSeleccionadas = JSON.parse(localStorage.getItem("ventas_seleccionadas") || "[]");
    var mapaClientes = JSON.parse(localStorage.getItem("mapa_clientes") || "{}");
    var mapaSucursales = JSON.parse(localStorage.getItem("mapa_sucursales") || "{}");

    if (!ventasSeleccionadas.length) {
        $ionicPopup.alert({
            title: 'Atención',
            template: 'No hay pedidos seleccionados'
        });
        $state.go('app.consolidado');
        return;
    }

    var COD_CONSOLIDADO = "CONSOLIDADO";
    var mapaDistribucion = {};
    var mapaDistribucionVisible = {};
    var registroInicioPorFactura = {};
    var facturasCargadas = {};
    var cargandoDetalle = false;
    var detalleListo = false;
    var envioEnCurso = false;

    function leerFacturasEnviadas() {
        try {
            var guardadas = JSON.parse(localStorage.getItem('ordenes_enviadas') || '[]');
            return Array.isArray(guardadas) ? guardadas.map(String) : [];
        } catch (e) { return []; }
    }

    function facturaYaEnviada(factura) {
        return leerFacturasEnviadas().indexOf(String(factura).trim()) !== -1;
    }

    function esSucursalValida(valor) {
        return valor !== null && valor !== undefined && String(valor).trim() !== '';
    }

    function resolverSucursalFactura(factura) {
        var diferido = $q.defer();
        factura = String(factura).trim();

        if (esSucursalValida(mapaSucursales[factura])) {
            diferido.resolve(String(mapaSucursales[factura]).trim());
            return diferido.promise;
        }

        connexionDatabase();
        db.readTransaction(function (tx) {
            tx.executeSql(
                'SELECT id_cliente FROM ordenes WHERE TRIM(CAST(cod_venta AS TEXT)) = ? LIMIT 1',
                [factura],
                function (tx, resultado) {
                    var sucursal = resultado.rows.length ? resultado.rows.item(0).id_cliente : null;
                    if (esSucursalValida(sucursal)) {
                        var sucursalLimpia = String(sucursal).trim();
                        mapaSucursales[factura] = sucursalLimpia;
                        localStorage.setItem('mapa_sucursales', JSON.stringify(mapaSucursales));
                        diferido.resolve(sucursalLimpia);
                    } else {
                        diferido.reject(new Error('No se encontro id_cliente (sucursal) para la factura ' + factura));
                    }
                },
                function (tx, error) {
                    diferido.reject(error);
                }
            );
        }, function (error) {
            diferido.reject(error);
        });

        return diferido.promise;
    }

    function registrarInicioFactura(factura) {
        factura = String(factura).trim();
        if (facturaYaEnviada(factura) ||
            localStorage.getItem('pepeneo_iniciado_' + factura) === 'true') {
            return $q.when(true);
        }
        if (registroInicioPorFactura[factura]) return registroInicioPorFactura[factura];

        var diferido = $q.defer();
        registroInicioPorFactura[factura] = diferido.promise;

        resolverSucursalFactura(factura).then(function (sucursal) {
            return pepeneoService.iniciarPepeneo(factura, sucursal);
        }).then(function () {
            localStorage.setItem('pepeneo_iniciado_' + factura, 'true');
            console.info('[Detalle General] Inicio confirmado por API, factura:', factura);
            diferido.resolve(true);
        }).catch(function (error) {
            diferido.reject(error);
        });

        diferido.promise.catch(function (error) {
            delete registroInicioPorFactura[factura];
            console.error('[Detalle General] NO se registro inicio para la factura ' + factura, error);
        });

        return diferido.promise;
    }

    localStorage.setItem('cod_venta', COD_CONSOLIDADO);

    $scope.pepeneo = [];
    $scope.hasMore = false;
    $scope.limite = 30;
    $scope.orden = 1;
    $scope.filtro = 1;
    $scope.moneda = localStorage.getItem('moneda');

    var text = '';

    $(document).unbind('keypress');
    $(document).on("keypress", function (event) {
        if (event.keyCode === 13) {
            event.preventDefault();
            $scope.scan();
        } else {
            text += String.fromCharCode(event.keyCode);
        }
    });

    $scope.getDetalle = function () {
        if (cargandoDetalle || envioEnCurso) return;
        cargandoDetalle = true;
        detalleListo = false;
        facturasCargadas = {};
        $ionicLoading.show({ template: 'Cargando detalle...' });
        connexionDatabase();
        mapaDistribucion = {};
        mapaDistribucionVisible = {};

        db.transaction(function (tx) {
            tx.executeSql('DELETE FROM detalle WHERE cod_venta=?', [COD_CONSOLIDADO]);
        }, function (error) {
            cargandoDetalle = false;
            $ionicLoading.hide();
            console.error('[Detalle General] Error limpiando el consolidado:', error);
            $ionicPopup.alert({ title: 'Error', template: 'No se pudo preparar el detalle.' });
        }, function () {
            var pendientes = ventasSeleccionadas.length;
            var erroresDeCarga = 0;

            if (pendientes === 0) {
                cargandoDetalle = false;
                $ionicLoading.hide();
                return;
            }

            function terminarFactura(error) {
                if (error) erroresDeCarga++;
                pendientes--;

                if (pendientes !== 0) return;
                cargandoDetalle = false;
                detalleListo = erroresDeCarga === 0;

                $scope.showAll($scope.orden, $scope.filtro, function (ok) {
                    $ionicLoading.hide();
                    if (!ok) {
                        $ionicPopup.alert({ title: 'Error', template: 'No se pudieron mostrar los productos.' });
                    } else if (erroresDeCarga > 0) {
                        $ionicPopup.alert({
                            title: 'Aviso',
                            template: 'No se cargaron ' + erroresDeCarga + ' factura(s). Verifique la conexión antes de enviar.'
                        });
                    }
                });
            }

            ventasSeleccionadas.forEach(function (idVenta) {
                var factura = String(idVenta).trim();
                if (!facturaYaEnviada(factura)) {
                    registrarInicioFactura(factura).catch(function () {});
                }

                pepeneoService.listarProductos(factura)
                    .then(function (response) {
                        if (!Array.isArray(response)) {
                            console.error('[Detalle General] Respuesta inválida para factura:', factura, response);
                            terminarFactura(true);
                            return;
                        }

                        db.transaction(function (tx) {
                            response.forEach(function (item) {
                                var codigo = String(item.prd_code);
                                var cliente = mapaClientes[factura] || factura;
                                var cantidad = Number(item.qty) || 0;

                                var ubicacionBodega = String(item.ubicacionBodega || '').trim();
                                var ubicacionBodega2 = String(item.ubicacionBodega2 || '').trim();
                                var ubicacionBodega3 = String(item.ubicacionBodega3 || '').trim();
                                var ubicacionBodega4 = String(item.ubicacionBodega4 || '').trim();
                                var ubicacionBodega5 = String(item.ubicacionBodega5 || '').trim();
                                var lote = String(item.lote || '').trim();
                                var existenciaLote = String(item.existenciaLote !== undefined && item.existenciaLote !== null ? item.existenciaLote : '').trim();
                                var fechaExpiracion = String(item.fechaExpiracion || '').trim();

                                if (esSucursalValida(item.id_cliente) && !esSucursalValida(mapaSucursales[factura])) {
                                    mapaSucursales[factura] = String(item.id_cliente).trim();
                                    localStorage.setItem('mapa_sucursales', JSON.stringify(mapaSucursales));
                                }

                                if (!mapaDistribucion[codigo]) {
                                    mapaDistribucion[codigo] = {};
                                }
                                mapaDistribucion[codigo][factura] =
                                    (Number(mapaDistribucion[codigo][factura]) || 0) + cantidad;

                                if (!mapaDistribucionVisible[codigo]) mapaDistribucionVisible[codigo] = {};
                                mapaDistribucionVisible[codigo][String(cliente)] =
                                    (Number(mapaDistribucionVisible[codigo][String(cliente)]) || 0) + cantidad;

                                tx.executeSql(
                                    'SELECT qty, ubicacionBodega, lote, existenciaLote, fechaExpiracion FROM detalle WHERE cod_venta=? AND prd_code=?',
                                    [COD_CONSOLIDADO, item.prd_code],
                                    function (tx, result) {
                                        if (result.rows.length > 0) {
                                            var actual = result.rows.item(0);
                                            var nuevaCantidad = (Number(actual.qty) || 0) + cantidad;

                                            tx.executeSql(
                                                'UPDATE detalle SET qty=?, ubicacionBodega=?, lote=?, existenciaLote=?, fechaExpiracion=? WHERE cod_venta=? AND prd_code=?',
                                                [
                                                    nuevaCantidad,
                                                    actual.ubicacionBodega || ubicacionBodega,
                                                    actual.lote || lote,
                                                    actual.existenciaLote || existenciaLote,
                                                    actual.fechaExpiracion || fechaExpiracion,
                                                    COD_CONSOLIDADO,
                                                    item.prd_code
                                                ]
                                            );
                                        } else {
                                            tx.executeSql(
                                                'INSERT INTO detalle (cod_venta, prd_code, prd_name, qty, barcode, barcode2, barcode3, barcode4, barcode5, ubicacionBodega, ubicacionBodega2, ubicacionBodega3, ubicacionBodega4, ubicacionBodega5, lote, existenciaLote, fechaExpiracion, scan, precio, oculto) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                                                [
                                                    COD_CONSOLIDADO,
                                                    item.prd_code,
                                                    unescape(item.prd_name || ''),
                                                    cantidad,
                                                    item.barcode || '',
                                                    item.barcode2 || '',
                                                    item.barcode3 || '',
                                                    item.barcode4 || '',
                                                    item.barcode5 || '',
                                                    ubicacionBodega,
                                                    ubicacionBodega2,
                                                    ubicacionBodega3,
                                                    ubicacionBodega4,
                                                    ubicacionBodega5,
                                                    lote,
                                                    existenciaLote,
                                                    fechaExpiracion,
                                                    0,
                                                    item.precio,
                                                    0
                                                ]
                                            );
                                        }
                                    }
                                );
                            });
                        }, function (error) {
                            console.error('[Detalle General] Error guardando factura ' + factura + ':', error);
                            terminarFactura(true);
                        }, function () {
                            facturasCargadas[factura] = true;
                            terminarFactura(false);
                        });
                    })
                    .catch(function (error) {
                        console.error('[Detalle General] Error consultando factura ' + factura + ':', error);
                        terminarFactura(true);
                    });
            });
        });
    };

    var ultimaConsultaVista = 0;

    $scope.showAll = function (orden, filtro, terminado) {
        var nuevoOrden = parseInt(orden, 10);
        var nuevoFiltro = parseInt(filtro, 10);

        if (nuevoOrden === 1 || nuevoOrden === 2) {
            $scope.orden = nuevoOrden;
        }
        if (nuevoFiltro >= 1 && nuevoFiltro <= 4) {
            $scope.filtro = nuevoFiltro;
        }

        connexionDatabase();
        var sql = 'SELECT * FROM detalle WHERE cod_venta=?';
        var parametros = [COD_CONSOLIDADO];

        switch (Number($scope.filtro)) {
            case 2:
                sql += ' AND COALESCE(scan, 0) = 0';
                break;
            case 3:
                sql += ' AND COALESCE(scan, 0) > COALESCE(qty, 0)';
                break;
            case 4:
                sql += ' AND COALESCE(scan, 0) < COALESCE(qty, 0)';
                break;
            default:
                break;
        }

        sql += Number($scope.orden) === 2
            ? ' ORDER BY prd_name COLLATE NOCASE DESC, prd_code DESC'
            : ' ORDER BY prd_name COLLATE NOCASE ASC, prd_code ASC';

        var numeroConsulta = ++ultimaConsultaVista;
        db.readTransaction(function (tx) {
            tx.executeSql(sql, parametros, function (tx, result) {
                var arr = [];
                for (var i = 0; i < result.rows.length; i++) {
                    var item = result.rows.item(i);
                    item.facturas = mapaDistribucionVisible[item.prd_code] || {};
                    arr.push(item);
                }

                $timeout(function () {
                    if (numeroConsulta !== ultimaConsultaVista) return;
                    $scope.limite = 30;
                    $scope.totalProductos = arr.length;
                    $scope.pepeneo = arr;
                    $scope.hasMore = arr.length > $scope.limite;
                    console.log('[Detalle General] Orden:', $scope.orden,
                                'Filtro:', $scope.filtro, 'Productos:', arr.length);
                    if (typeof terminado === 'function') terminado(true);
                }, 0);
            });
        }, function (error) {
            console.error('[Detalle General] Error al filtrar los productos:', error);
            if (typeof terminado === 'function') {
                $timeout(function () { terminado(false); }, 0);
            }
        });
    };

    $scope.cambiarOrden = function (orden) {
        $scope.showAll(orden, $scope.filtro);
    };

    $scope.cambiarFiltro = function (filtro) {
        $scope.showAll($scope.orden, filtro);
    };

    $scope.reiniciarFiltros = function () {
        $scope.showAll(1, 1);
    };

    $scope.loadMore = function () {
        $timeout(function () {
            $scope.limite += 30;
            $scope.hasMore = $scope.limite < $scope.pepeneo.length;
            $scope.$broadcast('scroll.infiniteScrollComplete');
        }, 0);
    };
    $scope.cargarMas = $scope.loadMore;

    $scope.scan = function () {
        var barcode = text.trim();
        text = '';
        if (!barcode) return;

        connexionDatabase();
        var encontrado = false;
        db.transaction(function (tx) {
            tx.executeSql(
                'UPDATE detalle SET scan = COALESCE(scan,0) + 1 WHERE (barcode=? OR barcode2=? OR barcode3=? OR barcode4=? OR barcode5=?) AND cod_venta=?',
                [barcode, barcode, barcode, barcode, barcode, COD_CONSOLIDADO],
                function (tx, result) {
                    encontrado = result.rowsAffected > 0;
                }
            );
        }, function (error) {
            console.error('[Detalle General] Error escaneando:', error);
        }, function () {
            if (encontrado) {
                $scope.showAll();
            } else {
                $timeout(function () {
                    $ionicPopup.alert({ title: 'Error', template: 'Producto no encontrado: ' + barcode });
                }, 0);
            }
        });
    };

    $scope.sendOrden = function () {
        if (envioEnCurso) {
            console.warn('[Detalle General] Envio en curso, se ignora un segundo clic.');
            return;
        }
        if (cargandoDetalle || !detalleListo) {
            $ionicPopup.alert({
                title: 'Aviso',
                template: 'La carga esta incompleta o hubo errores. Recargue las facturas antes de enviar.'
            });
            return;
        }
        envioEnCurso = true;
        connexionDatabase();
        db.readTransaction(function (tx) {
            tx.executeSql(
                'SELECT prd_code, SUM(COALESCE(CAST(scan AS INTEGER),0)) AS scan ' +
                'FROM detalle WHERE cod_venta=? AND CAST(scan AS INTEGER)>0 GROUP BY prd_code',
                [COD_CONSOLIDADO],
                function (tx, result) {
                    if (!result.rows.length) {
                        envioEnCurso = false;
                        $ionicPopup.alert({ title: 'Aviso', template: 'No hay productos escaneados o con conteo.' });
                        return;
                    }
                    var pendientesPorCodigo = {};
                    for (var i = 0; i < result.rows.length; i++) {
                        var fila = result.rows.item(i);
                        pendientesPorCodigo[String(fila.prd_code)] = Number(fila.scan) || 0;
                    }
                    var facturasConLista = [];
                    var sinProductos = [];
                    var previamenteEnviadas = [];

                    ventasSeleccionadas.forEach(function (idVenta) {
                        var factura = String(idVenta).trim();
                        if (!facturaYaEnviada(factura)) return;
                        previamenteEnviadas.push(factura);
                        Object.keys(pendientesPorCodigo).forEach(function (codigo) {
                            var cantidadFactura = mapaDistribucion[codigo] &&
                                Number(mapaDistribucion[codigo][factura]) || 0;
                            pendientesPorCodigo[codigo] -= Math.min(
                                pendientesPorCodigo[codigo], cantidadFactura);
                        });
                    });

                    ventasSeleccionadas.forEach(function (idVenta) {
                        var factura = String(idVenta).trim();
                        if (facturaYaEnviada(factura)) return;
                        var partes = [];
                        Object.keys(pendientesPorCodigo).forEach(function (codigo) {
                            var maximo = mapaDistribucion[codigo] &&
                                Number(mapaDistribucion[codigo][factura]) || 0;
                            var cantidad = Math.min(pendientesPorCodigo[codigo], maximo);
                            if (cantidad > 0) {
                                partes.push(codigo + '#' + cantidad);
                                pendientesPorCodigo[codigo] -= cantidad;
                            }
                        });
                        if (partes.length) facturasConLista.push({ factura: factura, lista: partes.join(';') });
                        else sinProductos.push(factura);
                    });

                    var sinDistribuir = Object.keys(pendientesPorCodigo).filter(function (codigo) {
                        return pendientesPorCodigo[codigo] > 0;
                    });
                    if (sinDistribuir.length) {
                        envioEnCurso = false;
                        console.error('[Detalle General] Productos que no se pudieron distribuir:',
                            pendientesPorCodigo);
                        $ionicPopup.alert({
                            title: 'Error',
                            template: 'Hay productos escaneados sin una factura destino valida. No se envio ninguna factura.'
                        });
                        return;
                    }
                    if (!facturasConLista.length) {
                        envioEnCurso = false;
                        $ionicPopup.alert({
                            title: 'Aviso',
                            template: 'No hay productos pendientes de enviar a las facturas reales.'
                        });
                        return;
                    }

                    $ionicLoading.show({ template: 'Validando inicio de facturas...' });
                    $q.all(facturasConLista.map(function (f) {
                        return registrarInicioFactura(f.factura);
                    })).then(function () {
                        var exitosas = [];
                        function siguiente(indice) {
                            if (indice === facturasConLista.length) {
                                envioEnCurso = false;
                                $ionicLoading.hide();
                                if (sinProductos.length) {
                                    $ionicPopup.alert({
                                        title: 'Envio parcial',
                                        template: 'Facturas enviadas: ' + exitosas.length +
                                            '. Sin productos asignados (no enviadas): ' + sinProductos.join(', ') +
                                            '. Esas facturas no tienen hora final de envio.'
                                    });
                                } else {
                                    $ionicPopup.alert({
                                        title: 'Exito',
                                        template: 'Se enviaron correctamente ' + exitosas.length + ' facturas.'
                                    });
                                    $state.go('app.consolidado');
                                }
                                return;
                            }
                            var actual = facturasConLista[indice];
                            $ionicLoading.show({ template: 'Enviando factura ' + actual.factura + '...' });
                            pepeneoService.enviarProductosFactura(actual.factura, actual.lista)
                                .then(function (respuesta) {
                                    console.info('[Detalle General] API confirmo factura:', actual.factura,
                                        'paquetes:', respuesta.paquetesConfirmados);
                                    var enviadas = leerFacturasEnviadas();
                                    if (enviadas.indexOf(actual.factura) < 0) {
                                        enviadas.push(actual.factura);
                                        localStorage.setItem('ordenes_enviadas', JSON.stringify(enviadas));
                                    }
                                    localStorage.removeItem('pepeneo_iniciado_' + actual.factura);
                                    localStorage.removeItem('pepeneo_fecha_inicio_' + actual.factura);
                                    delete registroInicioPorFactura[actual.factura];
                                    exitosas.push(actual.factura);
                                    siguiente(indice + 1);
                                }).catch(function (error) {
                                    envioEnCurso = false;
                                    $ionicLoading.hide();
                                    console.error('[Detalle General] Envio detenido:', actual.factura, error);
                                    $ionicPopup.alert({
                                        title: 'Envio incompleto',
                                        template: 'Confirmadas: ' + exitosas.join(', ') +
                                            '. Fallo factura ' + actual.factura +
                                            '. Revise lo registrado en el backend antes de reintentar: ' +
                                            String(error.message || error)
                                    });
                                });
                        }
                        siguiente(0);
                    }).catch(function (error) {
                        envioEnCurso = false;
                        $ionicLoading.hide();
                        console.error('[Detalle General] Registro de inicio no confirmado:', error);
                        $ionicPopup.alert({
                            title: 'No se puede enviar',
                            template: 'No se confirmo el inicio de todas las facturas en la API. ' +
                                'Verifique la sucursal y conexion. No se enviaron productos.'
                        });
                    });
                },
                function (tx, error) {
                    envioEnCurso = false;
                    console.error('[Detalle General] Error preparando envio:', error);
                    $ionicPopup.alert({ title: 'Error', template: 'No fue posible leer los productos.' });
                }
            );
        }, function (error) {
            envioEnCurso = false;
            console.error('[Detalle General] Error SQLite envio:', error);
            $ionicPopup.alert({ title: 'Error', template: 'No fue posible leer la lista del consolidado.' });
        });
    };

    $scope.manualInput = function (key, p) {
        var template = '<b>' + p.prd_name + '</b><br><label class="item item-input"><input id="ordQrty" type="number" pattern="[0-9]*"></label>';
        $ionicPopup.show({
            template: template,
            title: 'Conteo Manual',
            buttons: [
                { text: 'Cancelar' },
                {
                    text: 'Aceptar',
                    type: 'button-balanced',
                    onTap: function () {
                        var val = parseInt($('#ordQrty').val() || 0);
                        connexionDatabase();
                        db.transaction(function (tx) {
                            tx.executeSql('UPDATE detalle SET scan = COALESCE(scan,0) + ? WHERE prd_code=? AND cod_venta=?', [val, p.prd_code, COD_CONSOLIDADO]);
                        }, function (error) {
                            console.error('[Detalle General] Error en conteo manual:', error);
                        }, function () {
                            $scope.showAll();
                        });
                    }
                }
            ]
        });
    };

    $scope.resolver = function (p) {
        connexionDatabase();
        db.transaction(function (tx) {
            tx.executeSql('UPDATE detalle SET scan = 0 WHERE prd_code=? AND cod_venta=?', [p.prd_code, COD_CONSOLIDADO]);
        }, function (error) {
            console.error('[Detalle General] Error resolviendo:', error);
        }, function () {
            $scope.showAll();
        });
    };

    $scope.$on('$ionicView.enter', function () {
        $scope.getDetalle();
    });

});