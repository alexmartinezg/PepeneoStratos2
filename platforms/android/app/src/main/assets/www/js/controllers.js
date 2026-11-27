'use strict';
var pepeneoActual;
var filt;
var inventario;
angular.module('starter.controllers', ['ngCordova'])

    .controller('AppCtrl', function ($scope, $state, $ionicSideMenuDelegate, $ionicPopup, $cordovaToast) {
        // Form data for the login modal
        //algo que cambio aqui
        $(document).unbind('keypress');
        $scope.loginData = {};
        $scope.isExpanded = false;
        $scope.hasHeaderFabLeft = false;
        $scope.hasHeaderFabRight = false;


        var navIcons = document.getElementsByClassName('ion-navicon');
        for (var i = 0; i < navIcons.length; i++) {
            navIcons.addEventListener('click', function () {
                this.classList.toggle('active');
            });
        }

        $scope.hideNavBar = function () {
            document.getElementsByTagName('ion-nav-bar')[0].style.display = 'none';
        };

        $scope.showNavBar = function () {
            document.getElementsByTagName('ion-nav-bar')[0].style.display = 'block';
        };

        $scope.noHeader = function () {
            var content = document.getElementsByTagName('ion-content');
            for (var i = 0; i < content.length; i++) {
                if (content[i].classList.contains('has-header')) {
                    content[i].classList.toggle('has-header');
                }
            }
        };

        $scope.setExpanded = function (bool) {
            $scope.isExpanded = bool;
        };

        $scope.setHeaderFab = function (location) {
            var hasHeaderFabLeft = false;
            var hasHeaderFabRight = false;

            switch (location) {
                case 'left':
                    hasHeaderFabLeft = true;
                    break;
                case 'right':
                    hasHeaderFabRight = true;
                    break;
            }

            $scope.hasHeaderFabLeft = hasHeaderFabLeft;
            $scope.hasHeaderFabRight = hasHeaderFabRight;
        };

        $scope.hasHeader = function () {
            var content = document.getElementsByTagName('ion-content');
            for (var i = 0; i < content.length; i++) {
                if (!content[i].classList.contains('has-header')) {
                    content[i].classList.toggle('has-header');
                }
            }

        };

        $scope.hideHeader = function () {
            $scope.hideNavBar();
            $scope.noHeader();
        };

        $scope.showHeader = function () {
            $scope.showNavBar();
            $scope.hasHeader();
        };

        $scope.clearFabs = function () {
            var fabs = document.getElementsByClassName('button-fab');
            if (fabs.length && fabs.length > 1) {
                fabs[0].remove();
            }
        };
        $scope.resetData = function () {
            var customTemplate =
                '<b style="align:center">¿Seguro que quiere eliminar los pedidos guardados?</b><br>';

            $ionicPopup.show({
                template: customTemplate,
                title: '<b>Limpiar Memoria</b>',
                buttons: [{
                    text: 'Cancelar',
                    type: 'cancel',
                    onTap: function (e) {

                    }
                }, {
                    text: 'Vaciar',
                    type: 'accent',
                    onTap: function (e) {

                        connexionDatabase();
                        db.transaction((tx) => {
                            var query = "DELETE FROM detalle";
                            tx.executeSql(query, [], (tx, resultSet) => {
                                $ionicSideMenuDelegate.toggleRight();
                                alert('Se vaciaron los pedidos');

                            }, (tx, error) => {
                                console.log(error);
                            });
                        });


                    }
                }]
            });

        }

        $scope.logout = function () {
            //se elimina la ip y el usuario del localstorage.
            localStorage.removeItem("ip");
            localStorage.removeItem("user");

            $ionicSideMenuDelegate.toggleRight();
            $state.go('app.login');

            connexionDatabase();
            db.transaction((tx) => {
                var query = "DELETE FROM productos";
                tx.executeSql(query, [], (tx, resultSet) => {
                    $ionicSideMenuDelegate.toggleRight();
                }, (tx, error) => {
                    console.log(error);
                });
            });
            db.transaction((tx) => {
                var query = "DELETE FROM inventario";
                tx.executeSql(query, [], (tx, resultSet) => {
                    $ionicSideMenuDelegate.toggleRight();
                }, (tx, error) => {
                    console.log(error);
                });
            });

        }
        $scope.gotoHome = function () {
            $ionicSideMenuDelegate.toggleRight();
            $state.go('app.home');
        }
        $scope.gotoOrdenes = function () {
            $ionicSideMenuDelegate.toggleRight();
            $state.go('app.ordenes');
        }

        $scope.goInventarioResumen = function () {
            $ionicSideMenuDelegate.toggleRight();
            $state.go('app.inventario_resumen');
        }

        $scope.gotoDetalle = function () {
            $ionicSideMenuDelegate.toggleRight();
            $state.go('app.detalle');
        }
    })
    .controller('historyCtrl', function ($scope, $stateParams, $timeout, ionicMaterialMotion, ionicMaterialInk, $state) {
        $(document).unbind('keypress');
        $scope.$parent.showHeader();
        $scope.$parent.clearFabs();
        $scope.isExpanded = true;
        $scope.$parent.setExpanded(true);
        $scope.$parent.setHeaderFab('right');

        $timeout(function () {
            ionicMaterialMotion.fadeSlideIn({
                selector: '.animate-fade-slide-in .item'
            });
        }, 100);

        // Activate ink for controller
        ionicMaterialInk.displayEffect();


        $scope.gotoDetalle = function (id) {
            $state.go('app.detalle')
            localStorage.setItem('cod_venta', id)
        }

        $scope.init = function () {
            connexionDatabase()
            db.readTransaction(function (tx) {
                tx.executeSql("SELECT cod_venta, SUM(QTY) as cc, SUM(scan) as cv FROM detalle GROUP BY cod_venta", [], (tx, resultSet) => {
                    //console.log(resultSet.rows.length);
                    if (resultSet.rows.length != 0) {
                        var arr = []
                        //console.log(JSON.stringify(resultSet.rows));
                        for (var w = 0; w < resultSet.rows.length; w++) {
                            arr.push(resultSet.rows.item(w));
                            if (w == (resultSet.rows.length - 1)) {
                                pepeneoActual = arr;
                                //console.log(JSON.stringify(arr));
                                filt = arr;
                                $scope.stored = filt;
                                //console.log(JSON.stringify($scope.stored));
                                $scope.$apply();
                            }
                        }
                    }
                })
            })
        }
    })
    .controller('pendienteCtrl', function ($scope, $stateParams, $timeout, ionicMaterialMotion, ionicMaterialInk, $state) {
        $(document).unbind('keypress');
    })
