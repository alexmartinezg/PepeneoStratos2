angular.module('inventario_resumen.controllers', ['ngCordova'])
.controller('inventarioResumenCtrl', function (
    $scope, $stateParams, $timeout, $ionicPopup,
    $ionicLoading, ionicMaterialMotion, $http,
    $cordovaToast, $state
) {

    $scope.longitud = 0;
    $scope.orden = '';
    $scope.inventarioConError = [];
    $scope.inventarioTotal = [];
    $scope.inventarioResumenDia = [];
    $scope.detalleInventario = {};
    $scope.hasMore = false;

    $scope.$on('$ionicView.enter', function () {
        $scope.getInventario();
        $scope.loadInventario();
    });

    /* ===============================
       CARGA INVENTARIO LOCAL
    =============================== */
    $scope.loadInventario = function () {

        $scope.inventarioResumenDia = [];
        $scope.inventarioConError = [];

        connexionDatabase();

        db.readTransaction(function (tx) {
            var sql = "SELECT * FROM inventario ORDER BY id ASC";

            tx.executeSql(sql, [], function (tx, resultSet) {
                $ionicLoading.show();

                if (resultSet.rows.length > 0) {

                    $scope.longitud = resultSet.rows.length;
                    var values = [];

                    for (var i = 0; i < resultSet.rows.length; i++) {
                        values.push(resultSet.rows.item(i));
                    }

                    $scope.inventarioConError = alasql(
                        "SELECT * FROM ? ORDER BY id ASC",
                        [values]
                    );

                    $scope.inventarioResumen(values);
                }

                $ionicLoading.hide();
                $scope.$applyAsync();
            });
        });
    };

    /* ===============================
       OBTENER INVENTARIO REMOTO
    =============================== */
    $scope.getInventario = function () {

        connexionDatabase();

        db.readTransaction(function (tx) {
            var sql = "SELECT * FROM inventario ORDER BY id ASC";

            tx.executeSql(sql, [], function (tx, resultSet) {

                if (resultSet.rows.length > 0) return;

                var path;
                if (localStorage.getItem("desarrollo") == 1) {
                    path = getServerPath() + 'motorista/productos_pepeneo?tipo=2';
                } else {
                    path = getServerPath() + '&format=json&action=listarInventario&marcar_reorden=1';
                }

                $ionicLoading.show();

                $http.get(path).then(function (response) {

                    if (!Array.isArray(response.data) || response.data.length === 0) {
                        $ionicLoading.hide();
                        alert("Inventario vacío");
                        return;
                    }

                    var query = "INSERT INTO inventario (prd_code, prd_name, qty, barcode, scan, date, oculto, bodega) VALUES ";

                    var values = response.data.map(function (p) {
                        return "('" +
                            p.prd_code + "','" +
                            unescape(p.prd_name || '').replace(/['&]/g, '') + "','" +
                            p.qty + "','" +
                            unescape(p.barcode || '').replace(/['&]/g, '').trim() + "','0','" +
                            p.fecha + "','0','" +
                            p.prd_bodega + "')";
                    });

                    query += values.join(",");

                    ExcQuery(query, function () {
                        $ionicLoading.hide();
                        $scope.loadInventario();
                        alert("Inventario cargado y listo");
                    }, function () {
                        $ionicLoading.hide();
                        alert("Error al guardar inventario");
                    });

                }).catch(function () {
                    $ionicLoading.hide();
                    alert("Error de conexión");
                });
            });
        });
    };

    /* ===============================
       RESUMEN GENERAL
    =============================== */
    $scope.inventarioResumen = function (arr) {

        if (!Array.isArray(arr) || arr.length === 0) return;

        var totalProductos = arr.length;
        var totalEscaneados = arr.filter(p => p.scan > 0).length;
        var porcentaje = ((totalEscaneados / totalProductos) * 100).toFixed(2);

        $scope.detalleInventario = {
            tProductos: totalProductos,
            tProductosEscaneados: totalEscaneados,
            porcentajeAvance: porcentaje,
            dias: localStorage.getItem("divisionDias")
        };

        var dias = parseInt(localStorage.getItem("divisionDias")) || 1;
        var division = $scope.inventarioDivision(arr, dias);

        division.forEach(function (grupo) {
            var resumen = $scope.resumenInventario(grupo);
            if (resumen) {
                $scope.inventarioResumenDia.push(resumen);
            }
        });

        $scope.$applyAsync();
    };

    /* ===============================
       DIVISIÓN POR DÍAS (CORREGIDA)
    =============================== */
    $scope.inventarioDivision = function (arr, dias) {

        if (!Array.isArray(arr) || arr.length === 0) return [];

        dias = parseInt(dias) || 1;
        var size = Math.ceil(arr.length / dias);
        var result = [];

        for (var i = 0; i < arr.length; i += size) {
            var chunk = arr.slice(i, i + size);
            if (chunk.length > 0) result.push(chunk);
        }

        return result;
    };

    /* ===============================
       RESUMEN POR DÍA (FIX CRÍTICO)
    =============================== */
    $scope.resumenInventario = function (arr) {

        if (!Array.isArray(arr) || arr.length === 0) return null;

        var primero = arr[0];
        var ultimo = arr[arr.length - 1];

        return {
            total: arr.length,
            primero_elemento_name: primero.prd_name || '',
            primero_elemento_code: primero.prd_code || '',
            ultimo_elemento_name: ultimo.prd_name || '',
            ultimo_elemento_code: ultimo.prd_code || '',
            bodega: arr.filter(p => p.bodega == 1).length,
            ocultos: arr.filter(p => p.oculto == 1).length,
            por_contar: arr.filter(p => p.scan < p.qty && p.oculto == 0).length,
            error: arr.filter(p => p.scan > p.qty).length,
            limite1: primero.id,
            liminte2: ultimo.id,
            escaneados: arr.filter(p => p.scan > 0).length,
            porcentajeDia: ((arr.filter(p => p.scan > 0).length / arr.length) * 100).toFixed(2)
        };
    };

    /* ===============================
       IR A INVENTARIO
    =============================== */
    $scope.goInventario = function (dia, resumen) {
        localStorage.setItem('diaInventario', dia);
        localStorage.setItem('limite1', resumen.limite1);
        localStorage.setItem('limite2', resumen.liminte2);
        $state.go('app.inventario');
    };

    /* ===============================
       RESET INVENTARIO
    =============================== */
    $scope.resetPepeneo = function () {

        $ionicPopup.confirm({
            title: 'Reiniciar Conteo',
            template: '¿Seguro que deseas reiniciar el conteo del inventario?'
        }).then(function (res) {

            if (!res) return;

            connexionDatabase();
            db.transaction(function (tx) {

                tx.executeSql(
                    "UPDATE inventario SET scan = 0, oculto = 0",
                    [],
                    function () {
                        $scope.getInventario();
                        $scope.loadInventario();
                        $ionicPopup.alert({
                            title: 'Mensaje',
                            template: 'Inventario reiniciado con éxito'
                        });
                    },
                    function (tx, error) {
                        alert(error.message);
                    }
                );
            });
        });
    };

});
